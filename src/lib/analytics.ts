import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/** Dashboards bucket days in Bangladesh time so "today" matches the merchant's clock. */
export const ANALYTICS_TZ = "Asia/Dhaka";
const DAY_MS = 24 * 60 * 60 * 1000;

const dayKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: ANALYTICS_TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** The last `n` calendar days (oldest first) as YYYY-MM-DD keys, plus a safe lower bound for queries. */
export function lastDays(n: number): { days: string[]; since: Date } {
  const now = Date.now();
  const days = Array.from({ length: n }, (_, i) => dayKeyFmt.format(new Date(now - (n - 1 - i) * DAY_MS)));
  // one extra day of slack; rows outside `days` are simply ignored when bucketing
  return { days, since: new Date(now - (n + 1) * DAY_MS) };
}

type Row = { day: string; k: string; n: number };

function bucket(days: string[], rows: Row[], keys: string[]): Record<string, number[]> {
  const index = new Map(days.map((d, i) => [d, i]));
  const out: Record<string, number[]> = Object.fromEntries(keys.map((k) => [k, days.map(() => 0)]));
  for (const r of rows) {
    const i = index.get(r.day);
    if (i !== undefined && out[r.k]) out[r.k][i] = Number(r.n);
  }
  return out;
}

const localDay = (col: string) => Prisma.raw(`to_char((${col} AT TIME ZONE 'UTC') AT TIME ZONE '${ANALYTICS_TZ}', 'YYYY-MM-DD')`);
const wsFilter = (workspaceId: string | null) => (workspaceId ? Prisma.sql`AND "workspaceId" = ${workspaceId}` : Prisma.empty);

/** Customer messages vs AI replies per day. `workspaceId = null` → whole platform. */
export async function dailyMessages(workspaceId: string | null, n = 14) {
  const { days, since } = lastDays(n);
  const rows = await prisma.$queryRaw<Row[]>`
    SELECT ${localDay('"createdAt"')} AS day, "role"::text AS k, COUNT(*)::int AS n
    FROM "Message"
    WHERE "createdAt" >= ${since} AND "role"::text IN ('CUSTOMER', 'AI') ${wsFilter(workspaceId)}
    GROUP BY 1, 2`;
  const b = bucket(days, rows, ["CUSTOMER", "AI"]);
  return { days, customer: b.CUSTOMER, ai: b.AI };
}

/** Orders booked per day (all statuses). */
export async function dailyOrders(workspaceId: string | null, n = 14) {
  const { days, since } = lastDays(n);
  const rows = await prisma.$queryRaw<Row[]>`
    SELECT ${localDay('"createdAt"')} AS day, 'orders' AS k, COUNT(*)::int AS n
    FROM "Order"
    WHERE "createdAt" >= ${since} ${wsFilter(workspaceId)}
    GROUP BY 1`;
  return { days, orders: bucket(days, rows, ["orders"]).orders };
}

/** Service bookings per day (all statuses). */
export async function dailyBookings(workspaceId: string | null, n = 14) {
  const { days, since } = lastDays(n);
  const rows = await prisma.$queryRaw<Row[]>`
    SELECT ${localDay('"createdAt"')} AS day, 'bookings' AS k, COUNT(*)::int AS n
    FROM "Booking"
    WHERE "createdAt" >= ${since} ${wsFilter(workspaceId)}
    GROUP BY 1`;
  return { days, bookings: bucket(days, rows, ["bookings"]).bookings };
}

/**
 * Comments handled per day. Returns zeros if the Comment table does not exist yet
 * (i.e. the comment-automation migration has not been applied).
 */
export async function dailyComments(workspaceId: string | null, n = 14) {
  const { days, since } = lastDays(n);
  try {
    const rows = await prisma.$queryRaw<Row[]>`
      SELECT ${localDay('"createdAt"')} AS day, 'comments' AS k, COUNT(*)::int AS n
      FROM "Comment"
      WHERE "createdAt" >= ${since} AND "status"::text IN ('REPLIED', 'PARTIAL') ${wsFilter(workspaceId)}
      GROUP BY 1`;
    return { days, comments: bucket(days, rows, ["comments"]).comments, available: true };
  } catch {
    return { days, comments: days.map(() => 0), available: false };
  }
}
