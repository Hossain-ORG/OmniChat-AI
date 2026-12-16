import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { addDays, addMonths, dateFromDayKey } from "@/lib/finance-shared";

export interface DashboardSeries {
  keys: string[];
  customer: number[];
  ai: number[];
  orders: number[];
  comments: number[];
  /** Approved top-ups plus other income, in taka. */
  income: number[];
  expense: number[];
}

type Row = { k: string; s: string; n: bigint | number | null };

/**
 * Everything the overview charts draw, split by Bangladesh day ("YYYY-MM-DD" keys) or month
 * ("YYYY-MM" keys). The keys must be consecutive and oldest first.
 */
export async function dashboardSeries(bucket: "day" | "month", keys: string[]): Promise<DashboardSeries> {
  const empty = () => keys.map(() => 0);
  if (keys.length === 0) return { keys, customer: [], ai: [], orders: [], comments: [], income: [], expense: [] };

  const fmt = bucket === "day" ? "YYYY-MM-DD" : "YYYY-MM";
  const first = bucket === "day" ? keys[0] : `${keys[0]}-01`;
  const last = keys[keys.length - 1];
  const since = dateFromDayKey(first);
  const until = dateFromDayKey(bucket === "day" ? addDays(last, 1) : addMonths(`${last}-01`, 1));
  const at = (col: string) => Prisma.raw(`to_char((${col} AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Dhaka', '${fmt}')`);
  const between = (col: string) => Prisma.sql`${Prisma.raw(col)} >= ${since} AND ${Prisma.raw(col)} < ${until}`;

  const [messages, orders, comments, topups, income, expense] = await Promise.all([
    prisma.$queryRaw<Row[]>`
      SELECT ${at('"createdAt"')} AS k, "role"::text AS s, COUNT(*)::int AS n
      FROM "Message"
      WHERE ${between('"createdAt"')} AND "role"::text IN ('CUSTOMER', 'AI')
      GROUP BY 1, 2`,
    prisma.$queryRaw<Row[]>`
      SELECT ${at('"createdAt"')} AS k, '' AS s, COUNT(*)::int AS n FROM "Order" WHERE ${between('"createdAt"')} GROUP BY 1`,
    // The Comment table comes with the comment-automation migration; zeros until it exists.
    prisma.$queryRaw<Row[]>`
      SELECT ${at('"createdAt"')} AS k, '' AS s, COUNT(*)::int AS n
      FROM "Comment"
      WHERE ${between('"createdAt"')} AND "status"::text IN ('REPLIED', 'PARTIAL')
      GROUP BY 1`.catch(() => [] as Row[]),
    prisma.$queryRaw<Row[]>`
      SELECT ${at('COALESCE("reviewedAt", "createdAt")')} AS k, '' AS s, SUM("amountBdt") AS n
      FROM "CreditTopupRequest"
      WHERE "status"::text = 'APPROVED' AND ${between('COALESCE("reviewedAt", "createdAt")')}
      GROUP BY 1`,
    prisma.$queryRaw<Row[]>`
      SELECT ${at('"receivedAt"')} AS k, '' AS s, SUM("amountBdt") AS n FROM "FinanceIncome" WHERE ${between('"receivedAt"')} GROUP BY 1`,
    prisma.$queryRaw<Row[]>`
      SELECT ${at('"paidAt"')} AS k, '' AS s, SUM("amountBdt") AS n FROM "FinanceExpense" WHERE ${between('"paidAt"')} GROUP BY 1`,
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
    comments: fill(comments),
    income: fill(income, undefined, fill(topups)),
    expense: fill(expense),
  };
}
