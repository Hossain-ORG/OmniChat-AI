import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { addDays, addMonths, dateFromDayKey } from "@/lib/finance-shared";

export interface DashboardSeries {
  keys: string[];
  customer: number[];
  ai: number[];
  orders: number[];
  bookings: number[];
  comments: number[];
  /** Approved top-ups plus other income, in taka (platform only). */
  income: number[];
  expense: number[];
}

type Row = { k: string; s: string; n: bigint | number | null };

/**
 * Everything the overview charts draw, split by Bangladesh day ("YYYY-MM-DD" keys) or month
 * ("YYYY-MM" keys). The keys must be consecutive and oldest first.
 * With `workspaceId`, counts only that business (the merchant dashboard); without, the whole
 * platform plus its income and spending (the super admin overview).
 */
export async function dashboardSeries(
  bucket: "day" | "month",
  keys: string[],
  opts: { workspaceId?: string; bookings?: boolean } = {},
): Promise<DashboardSeries> {
  const empty = () => keys.map(() => 0);
  if (keys.length === 0) return { keys, customer: [], ai: [], orders: [], bookings: [], comments: [], income: [], expense: [] };

  const fmt = bucket === "day" ? "YYYY-MM-DD" : "YYYY-MM";
  const first = bucket === "day" ? keys[0] : `${keys[0]}-01`;
  const last = keys[keys.length - 1];
  const since = dateFromDayKey(first);
  const until = dateFromDayKey(bucket === "day" ? addDays(last, 1) : addMonths(`${last}-01`, 1));
  const at = (col: string) => Prisma.raw(`to_char((${col} AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Dhaka', '${fmt}')`);
  const between = (col: string) => Prisma.sql`${Prisma.raw(col)} >= ${since} AND ${Prisma.raw(col)} < ${until}`;
  const ws = opts.workspaceId ? Prisma.sql`AND "workspaceId" = ${opts.workspaceId}` : Prisma.empty;
  const platform = !opts.workspaceId;
  const none = Promise.resolve([] as Row[]);

  const [messages, orders, bookings, comments, topups, income, expense] = await Promise.all([
    prisma.$queryRaw<Row[]>`
      SELECT ${at('"createdAt"')} AS k, "role"::text AS s, COUNT(*)::int AS n
      FROM "Message"
      WHERE ${between('"createdAt"')} AND "role"::text IN ('CUSTOMER', 'AI') ${ws}
      GROUP BY 1, 2`,
    prisma.$queryRaw<Row[]>`
      SELECT ${at('"createdAt"')} AS k, '' AS s, COUNT(*)::int AS n FROM "Order" WHERE ${between('"createdAt"')} AND "isTest" = false ${ws} GROUP BY 1`,
    opts.bookings
      ? prisma.$queryRaw<Row[]>`
          SELECT ${at('"createdAt"')} AS k, '' AS s, COUNT(*)::int AS n
          FROM "Booking" WHERE ${between('"createdAt"')} AND "isTest" = false ${ws} GROUP BY 1`
      : none,
    // The Comment table comes with the comment-automation migration; zeros until it exists.
    prisma.$queryRaw<Row[]>`
      SELECT ${at('"createdAt"')} AS k, '' AS s, COUNT(*)::int AS n
      FROM "Comment"
      WHERE ${between('"createdAt"')} AND "status"::text IN ('REPLIED', 'PARTIAL') ${ws}
      GROUP BY 1`.catch(() => [] as Row[]),
    platform
      ? prisma.$queryRaw<Row[]>`
          SELECT ${at('COALESCE("reviewedAt", "createdAt")')} AS k, '' AS s, SUM("amountBdt") AS n
          FROM "CreditTopupRequest"
          WHERE "status"::text = 'APPROVED' AND ${between('COALESCE("reviewedAt", "createdAt")')}
          GROUP BY 1`
      : none,
    platform
      ? prisma.$queryRaw<Row[]>`
          SELECT ${at('"receivedAt"')} AS k, '' AS s, SUM("amountBdt") AS n FROM "FinanceIncome" WHERE ${between('"receivedAt"')} GROUP BY 1`
      : none,
    platform
      ? prisma.$queryRaw<Row[]>`
          SELECT ${at('"paidAt"')} AS k, '' AS s, SUM("amountBdt") AS n FROM "FinanceExpense" WHERE ${between('"paidAt"')} GROUP BY 1`
      : none,
  ]);

  const index = new Map(keys.map((k, i) => [k, i]));
  const fill = (rows: Row[], only?: string, into = empty()) => {
    for (const r of rows) {
      const i = index.get(r.k);
      if (i !== undefined && (only === undefined || r.s === only)) into[i] += Number(r.n ?? 0);
    }
    return into;
  };

  return {
    keys,
    customer: fill(messages, "CUSTOMER"),
    ai: fill(messages, "AI"),
    orders: fill(orders),
    bookings: fill(bookings),
    comments: fill(comments),
    income: fill(income, undefined, fill(topups)),
    expense: fill(expense),
  };
}

/** The chart caption for a period: "ডিসেম্বর ২০২৬, দিন অনুযায়ী", "শেষ ১২ মাস"… */
export function chartScopeText(view: "day" | "month" | "year" | "all", bucket: "day" | "month", label: string, bn: boolean): string {
  if (view === "day") return bn ? `${label} পর্যন্ত ১৪ দিন` : `14 days up to ${label}`;
  if (view === "all") return bn ? "শেষ ১২ মাস, মাস অনুযায়ী" : "Last 12 months, by month";
  if (bucket === "day") return bn ? `${label}, দিন অনুযায়ী` : `${label}, by day`;
  return bn ? `${label}, মাস অনুযায়ী` : `${label}, by month`;
}
