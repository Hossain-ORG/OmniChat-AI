import { localDigits, type Lang } from "@/lib/i18n";
import { addDays, addMonths, dateFromDayKey, dayKeyOf, isValidDayKey, monthOf, lastMonths, showDay } from "@/lib/finance-shared";

/**
 * The admin overview's time filter: one day, one month, one year, or everything.
 * `at` names which one (YYYY-MM-DD, YYYY-MM or YYYY); the default is the current month.
 */
export const DASH_VIEWS = ["day", "month", "year", "all"] as const;
export type DashView = (typeof DASH_VIEWS)[number];

export interface DashPeriod {
  view: DashView;
  at: string;
  /** Bangladesh days: `from` inclusive, `to` exclusive; null for "all". */
  from: string | null;
  to: string | null;
  /** The period just before, for "x% more than last month"; null for "all". */
  prev: { from: string; to: string } | null;
  prevAt: string | null;
  /** Null when the next period is in the future. */
  nextAt: string | null;
  /** How the charts split the period, and the bars or points they show. */
  bucket: "day" | "month";
  keys: string[];
}

const FIRST_YEAR = 2020;

function daysFrom(from: string, toExclusive: string): string[] {
  const out: string[] = [];
  for (let d = from; d < toExclusive; d = addDays(d, 1)) out.push(d);
  return out;
}

export function resolveDashPeriod(viewRaw: string | undefined, atRaw: string | undefined, now: Date | number = Date.now()): DashPeriod {
  const view: DashView = (DASH_VIEWS as readonly string[]).includes(viewRaw ?? "") ? (viewRaw as DashView) : "month";
  const today = dayKeyOf(now);
  const thisMonth = monthOf(today);
  const thisYear = today.slice(0, 4);
  const raw = (atRaw ?? "").trim();

  if (view === "day") {
    const at = isValidDayKey(raw) && raw <= today && raw >= `${FIRST_YEAR}-01-01` ? raw : today;
    const prevDay = addDays(at, -1);
    return {
      view,
      at,
      from: at,
      to: addDays(at, 1),
      prev: { from: prevDay, to: at },
      prevAt: prevDay >= `${FIRST_YEAR}-01-01` ? prevDay : null,
      nextAt: at < today ? addDays(at, 1) : null,
      // One day is a single bar, so the charts show the two weeks up to it.
      bucket: "day",
      keys: daysFrom(addDays(at, -13), addDays(at, 1)),
    };
  }

  if (view === "year") {
    const at = /^\d{4}$/.test(raw) && raw <= thisYear && Number(raw) >= FIRST_YEAR ? raw : thisYear;
    const from = `${at}-01-01`;
    const to = addMonths(from, 12);
    const months = Array.from({ length: 12 }, (_, i) => monthOf(addMonths(from, i))).filter((m) => m <= thisMonth);
    return {
      view,
      at,
      from,
      to,
      prev: { from: addMonths(from, -12), to: from },
      prevAt: Number(at) > FIRST_YEAR ? String(Number(at) - 1) : null,
      nextAt: at < thisYear ? String(Number(at) + 1) : null,
      bucket: "month",
      keys: months,
    };
  }

  if (view === "all") {
    return { view, at: "", from: null, to: null, prev: null, prevAt: null, nextAt: null, bucket: "month", keys: lastMonths(12, now) };
  }

  const at = /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) && raw <= thisMonth && raw >= `${FIRST_YEAR}-01` ? raw : thisMonth;
  const from = `${at}-01`;
  const to = addMonths(from, 1);
  return {
    view,
    at,
    from,
    to,
    prev: { from: addMonths(from, -1), to: from },
    prevAt: at > `${FIRST_YEAR}-01` ? monthOf(addMonths(from, -1)) : null,
    nextAt: at < thisMonth ? monthOf(to) : null,
    bucket: "day",
    // Up to today in the current month, so the chart doesn't end in empty days.
    keys: daysFrom(from, to <= today ? to : addDays(today, 1)),
  };
}

/** Query bounds for a period; empty for "all". */
export function dashRange(p: { from: string | null; to: string | null }): { gte?: Date; lt?: Date } {
  return { ...(p.from ? { gte: dateFromDayKey(p.from) } : {}), ...(p.to ? { lt: dateFromDayKey(p.to) } : {}) };
}

/** "ডিসেম্বর ২০২৬", "16/12/2026", "২০২৬" or "শুরু থেকে". */
export function dashPeriodLabel(view: DashView, at: string, lang: Lang): string {
  const bn = lang === "bn";
  if (view === "all") return bn ? "শুরু থেকে এ পর্যন্ত" : "All time";
  if (view === "day") return showDay(at, lang);
  if (view === "year") return localDigits(at, lang);
  return new Date(`${at}-01T00:00:00Z`).toLocaleDateString(bn ? "bn-BD" : "en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** "আগের মাসের", for "x% more than last month". */
export function dashPrevName(view: DashView, bn: boolean): string {
  if (view === "day") return bn ? "আগের দিনের" : "the day before";
  if (view === "year") return bn ? "আগের বছরের" : "last year";
  return bn ? "আগের মাসের" : "last month";
}
