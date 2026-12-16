import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { localDigits } from "@/lib/i18n";
import { formatMoney } from "@/lib/utils";
import { sendAdminRenewalAlert } from "@/lib/notifications";
import {
  CYCLE_INFO,
  addDays,
  dateFromDayKey,
  dayKeyOf,
  daysBetween,
  lastMonths,
  type FinanceCategoryId,
  type RenewalCycleId,
} from "@/lib/finance-shared";

export interface FinanceExpenseItem {
  id: string;
  title: string;
  category: FinanceCategoryId;
  vendor: string | null;
  amountBdt: number;
  usdAmount: number | null;
  note: string | null;
  /** YYYY-MM-DD, Bangladesh day. */
  paidAt: string;
  renewCycle: RenewalCycleId;
  renewsAt: string | null;
  renewedAt: string | null;
  /** Whether this payment renewed an earlier one. */
  isRenewal: boolean;
}

export interface FinanceIncomeItem {
  id: string;
  title: string;
  source: string | null;
  amountBdt: number;
  note: string | null;
  receivedAt: string;
}

export interface RenewalItem extends FinanceExpenseItem {
  renewsAt: string;
  /** Whole Bangladesh days until the renewal; negative once it has passed. */
  daysLeft: number;
}

type ExpenseRow = Prisma.FinanceExpenseGetPayload<object>;

export function toExpenseItem(r: ExpenseRow): FinanceExpenseItem {
  return {
    id: r.id,
    title: r.title,
    category: r.category,
    vendor: r.vendor,
    amountBdt: r.amountBdt,
    usdAmount: r.usdAmount,
    note: r.note,
    paidAt: dayKeyOf(r.paidAt),
    renewCycle: r.renewCycle,
    renewsAt: r.renewsAt ? dayKeyOf(r.renewsAt) : null,
    renewedAt: r.renewedAt?.toISOString() ?? null,
    isRenewal: Boolean(r.previousId),
  };
}

export function toIncomeItem(r: Prisma.FinanceIncomeGetPayload<object>): FinanceIncomeItem {
  return {
    id: r.id,
    title: r.title,
    source: r.source,
    amountBdt: r.amountBdt,
    note: r.note,
    receivedAt: dayKeyOf(r.receivedAt),
  };
}

/** A renewal is waiting while the item has a renewal date and has not been renewed yet. */
export const PENDING_RENEWAL = { renewedAt: null, renewsAt: { not: null } } satisfies Prisma.FinanceExpenseWhereInput;

/** Items still waiting for renewal, soonest first (overdue ones lead). */
export async function upcomingRenewals(opts: { withinDays?: number; take?: number } = {}): Promise<RenewalItem[]> {
  const today = dayKeyOf();
  const rows = await prisma.financeExpense.findMany({
    where: {
      ...PENDING_RENEWAL,
      ...(opts.withinDays !== undefined ? { renewsAt: { lt: dateFromDayKey(addDays(today, opts.withinDays + 1)) } } : {}),
    },
    orderBy: { renewsAt: "asc" },
    take: opts.take,
  });
  return rows.map((r) => {
    const item = toExpenseItem(r);
    return { ...item, renewsAt: item.renewsAt!, daysLeft: daysBetween(today, item.renewsAt!) };
  });
}

type Range = { gte?: Date; lt?: Date };
const hasRange = (r: Range) => Boolean(r.gte || r.lt);

/** Approved top-ups count on the day they were approved (or created, for old rows without a review time). */
function topupWhere(range: Range): Prisma.CreditTopupRequestWhereInput {
  if (!hasRange(range)) return { status: "APPROVED" };
  return { status: "APPROVED", OR: [{ reviewedAt: range }, { reviewedAt: null, createdAt: range }] };
}

export interface FinanceTotals {
  topups: number;
  topupCount: number;
  otherIncome: number;
  income: number;
  expense: number;
  profit: number;
}

export async function financeTotals(range: Range): Promise<FinanceTotals> {
  const [top, inc, exp] = await Promise.all([
    prisma.creditTopupRequest.aggregate({ where: topupWhere(range), _sum: { amountBdt: true }, _count: true }),
    prisma.financeIncome.aggregate({ where: hasRange(range) ? { receivedAt: range } : {}, _sum: { amountBdt: true } }),
    prisma.financeExpense.aggregate({ where: hasRange(range) ? { paidAt: range } : {}, _sum: { amountBdt: true } }),
  ]);
  const topups = top._sum.amountBdt ?? 0;
  const otherIncome = inc._sum.amountBdt ?? 0;
  const expense = exp._sum.amountBdt ?? 0;
  const income = topups + otherIncome;
  return { topups, topupCount: top._count, otherIncome, income, expense, profit: income - expense };
}

export interface CategoryTotal {
  category: FinanceCategoryId;
  amount: number;
  count: number;
}

export async function expenseByCategory(range: Range): Promise<CategoryTotal[]> {
  const rows = await prisma.financeExpense.groupBy({
    by: ["category"],
    where: hasRange(range) ? { paidAt: range } : {},
    _sum: { amountBdt: true },
    _count: true,
  });
  return rows
    .map((r) => ({ category: r.category, amount: r._sum.amountBdt ?? 0, count: r._count }))
    .sort((a, b) => b.amount - a.amount);
}

export interface MonthlyFinance {
  /** YYYY-MM, oldest first. */
  months: string[];
  topups: number[];
  otherIncome: number[];
  expense: number[];
}

const dhakaMonth = (col: string) => Prisma.raw(`to_char((${col} AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Dhaka', 'YYYY-MM')`);

/** Income and spending per Bangladesh month for the last `n` months. */
export async function monthlyFinance(n = 12): Promise<MonthlyFinance> {
  const months = lastMonths(n);
  const since = dateFromDayKey(`${months[0]}-01`);
  type Row = { m: string; n: bigint | number | null };
  const [top, inc, exp] = await Promise.all([
    prisma.$queryRaw<Row[]>`
      SELECT ${dhakaMonth('COALESCE("reviewedAt", "createdAt")')} AS m, SUM("amountBdt") AS n
      FROM "CreditTopupRequest"
      WHERE "status"::text = 'APPROVED' AND COALESCE("reviewedAt", "createdAt") >= ${since}
      GROUP BY 1`,
    prisma.$queryRaw<Row[]>`
      SELECT ${dhakaMonth('"receivedAt"')} AS m, SUM("amountBdt") AS n
      FROM "FinanceIncome" WHERE "receivedAt" >= ${since} GROUP BY 1`,
    prisma.$queryRaw<Row[]>`
      SELECT ${dhakaMonth('"paidAt"')} AS m, SUM("amountBdt") AS n
      FROM "FinanceExpense" WHERE "paidAt" >= ${since} GROUP BY 1`,
  ]);
  const fill = (rows: Row[]) => {
    const byMonth = new Map(rows.map((r) => [r.m, Number(r.n ?? 0)]));
    return months.map((m) => byMonth.get(m) ?? 0);
  };
  return { months, topups: fill(top), otherIncome: fill(inc), expense: fill(exp) };
}

/**
 * What the recurring items cost per month on average, from each one's latest price:
 * a yearly ৳1,200 domain adds ৳100. One-off spending is not part of it.
 */
export async function monthlyFixedCost(): Promise<{ perMonth: number; items: number }> {
  const rows = await prisma.financeExpense.findMany({
    where: PENDING_RENEWAL,
    select: { amountBdt: true, renewCycle: true, paidAt: true, renewsAt: true },
  });
  let perMonth = 0;
  for (const r of rows) {
    let months = CYCLE_INFO[r.renewCycle].months;
    if (!months && r.renewsAt) months = Math.max(1, Math.round(daysBetween(dayKeyOf(r.paidAt), dayKeyOf(r.renewsAt)) / 30.44));
    if (months) perMonth += r.amountBdt / months;
  }
  return { perMonth: Math.round(perMonth), items: rows.length };
}

// ── Renewal reminders ─────────────────────────────────────────────────────────

function reminderText(title: string, daysLeft: number, renewsAt: string, amountBdt: number) {
  const dateBn = localDigits(renewsAt.split("-").reverse().join("/"), "bn");
  const dateEn = renewsAt.split("-").reverse().join("/");
  const price = formatMoney(amountBdt);
  if (daysLeft < 0) {
    return {
      titleBn: `"${title}" এর রিনিউয়ের তারিখ পার হয়ে গেছে`,
      titleEn: `"${title}" is past its renewal date`,
      detail: `${dateEn} · ${price}`,
      detailBn: `তারিখ ছিল ${dateBn} · আগেরবার ${localDigits(price, "bn")}`,
    };
  }
  const whenBn = daysLeft === 0 ? "আজ" : daysLeft === 1 ? "কাল" : `${localDigits(daysLeft, "bn")} দিন পর`;
  const whenEn = daysLeft === 0 ? "today" : daysLeft === 1 ? "tomorrow" : `in ${daysLeft} days`;
  return {
    titleBn: `${whenBn} "${title}" রিনিউ করতে হবে`,
    titleEn: `"${title}" renews ${whenEn}`,
    detail: `${dateEn} · ${price}`,
    detailBn: `${dateBn} · আগেরবার ${localDigits(price, "bn")}`,
  };
}

/**
 * Sends the 7-days-before and 1-day-before alerts that are due, each once per renewal.
 * An item added late gets only the nearer one. Safe to run often and from several places:
 * each alert is claimed in the database before it is sent.
 */
export async function runRenewalReminders(now = new Date()): Promise<number> {
  const today = dayKeyOf(now);
  const rows = await prisma.financeExpense.findMany({
    where: {
      renewedAt: null,
      renewsAt: { not: null, lt: dateFromDayKey(addDays(today, 8)) },
      OR: [{ reminded7At: null }, { reminded1At: null }],
    },
    select: { id: true, title: true, amountBdt: true, renewsAt: true, reminded7At: true, reminded1At: true },
  });
  let sent = 0;
  for (const r of rows) {
    const renewsAt = dayKeyOf(r.renewsAt!);
    const daysLeft = daysBetween(today, renewsAt);
    const near = daysLeft <= 1 && !r.reminded1At;
    const week = !near && daysLeft <= 7 && !r.reminded7At;
    if (!near && !week) continue;
    const claimed = await prisma.financeExpense.updateMany({
      where: near ? { id: r.id, reminded1At: null } : { id: r.id, reminded7At: null },
      data: near ? { reminded1At: now, reminded7At: r.reminded7At ?? now } : { reminded7At: now },
    });
    if (claimed.count === 0) continue;
    const text = reminderText(r.title, daysLeft, renewsAt, r.amountBdt);
    await sendAdminRenewalAlert({ id: r.id, titleBn: text.titleBn, titleEn: text.titleEn, detail: text.detailBn, detailEn: text.detail });
    sent++;
  }
  return sent;
}

/** Checks now, without waiting for the throttle: after a renewal date was added or changed. */
export function kickRenewalReminders(): void {
  void runRenewalReminders().catch((err) => console.error("[finance] renewal reminders failed:", err));
}

const g = globalThis as unknown as { __renewalCheckAt?: number };

/** Runs the reminders at most every 10 minutes; for pages and polls that happen anyway. */
export function maybeRunRenewalReminders(): void {
  const now = Date.now();
  if (g.__renewalCheckAt && now - g.__renewalCheckAt < 10 * 60 * 1000) return;
  g.__renewalCheckAt = now;
  void runRenewalReminders().catch((err) => console.error("[finance] renewal reminders failed:", err));
}
