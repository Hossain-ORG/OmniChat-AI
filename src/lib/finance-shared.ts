import { localDigits, type Lang } from "@/lib/i18n";

/**
 * Finance helpers that both the server and the browser use: categories, renewal cycles,
 * Bangladesh calendar days and report periods. Days are YYYY-MM-DD in Asia/Dhaka (UTC+6, no DST).
 */

export const FINANCE_CATEGORIES = ["DOMAIN", "HOSTING", "AI_CREDIT", "ADS", "BANK_CHARGE", "SOFTWARE", "OTHER"] as const;
export type FinanceCategoryId = (typeof FINANCE_CATEGORIES)[number];

export const RENEWAL_CYCLES = ["NONE", "MONTHLY", "QUARTERLY", "YEARLY", "CUSTOM"] as const;
export type RenewalCycleId = (typeof RENEWAL_CYCLES)[number];

export const CATEGORY_INFO: Record<FinanceCategoryId, { bn: string; en: string; color: string }> = {
  DOMAIN: { bn: "ডোমেইন", en: "Domain", color: "#338ced" },
  HOSTING: { bn: "হোস্টিং / সার্ভার", en: "Hosting / server", color: "#a78bff" },
  AI_CREDIT: { bn: "AI ক্রেডিট", en: "AI credit", color: "#22d3a6" },
  ADS: { bn: "বিজ্ঞাপন", en: "Ads", color: "#e24d8b" },
  BANK_CHARGE: { bn: "ব্যাংক / লেনদেন চার্জ", en: "Bank / transfer fees", color: "#f59e0b" },
  SOFTWARE: { bn: "সফটওয়্যার / সাবস্ক্রিপশন", en: "Software / subscriptions", color: "#0ea5e9" },
  OTHER: { bn: "অন্যান্য", en: "Other", color: "#94a3b8" },
};

export const CYCLE_INFO: Record<RenewalCycleId, { bn: string; en: string; months: number }> = {
  NONE: { bn: "একবারের খরচ", en: "One-off", months: 0 },
  MONTHLY: { bn: "প্রতি মাসে", en: "Monthly", months: 1 },
  QUARTERLY: { bn: "প্রতি ৩ মাসে", en: "Every 3 months", months: 3 },
  YEARLY: { bn: "প্রতি বছর", en: "Yearly", months: 12 },
  CUSTOM: { bn: "নিজের দেওয়া তারিখে", en: "On a date I set", months: 0 },
};

export const categoryLabel = (c: FinanceCategoryId, bn: boolean) => (bn ? CATEGORY_INFO[c].bn : CATEGORY_INFO[c].en);
export const cycleLabel = (c: RenewalCycleId, bn: boolean) => (bn ? CYCLE_INFO[c].bn : CYCLE_INFO[c].en);

const DAY_MS = 24 * 60 * 60 * 1000;
const dhakaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" });

export const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** The Bangladesh calendar day of a moment, as YYYY-MM-DD. */
export function dayKeyOf(date: Date | number = Date.now()): string {
  return dhakaDay.format(typeof date === "number" ? new Date(date) : date);
}

/** Midnight in Bangladesh at the start of a YYYY-MM-DD day. */
export function dateFromDayKey(key: string): Date {
  return new Date(`${key}T00:00:00+06:00`);
}

export function isValidDayKey(key: string): boolean {
  if (!DAY_KEY_RE.test(key)) return false;
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Whole days from `from` to `to` (both YYYY-MM-DD): tomorrow is 1, yesterday is -1. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

/** `key` moved by whole days. */
export function addDays(key: string, days: number): string {
  return new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** `key` moved by whole months; the 31st becomes the last day of a shorter month. */
export function addMonths(key: string, months: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = total % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${ny}-${String(nm + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/** The next renewal day after a payment on `from`, or null when the cycle has no fixed length. */
export function nextRenewalDay(from: string, cycle: RenewalCycleId): string | null {
  const months = CYCLE_INFO[cycle].months;
  return months > 0 ? addMonths(from, months) : null;
}

/** YYYY-MM of a day key. */
export const monthOf = (key: string) => key.slice(0, 7);

/** The last `n` months, oldest first, as YYYY-MM (Bangladesh calendar). */
export function lastMonths(n: number, now: Date | number = Date.now()): string[] {
  const first = `${monthOf(dayKeyOf(now))}-01`;
  return Array.from({ length: n }, (_, i) => monthOf(addMonths(first, i - (n - 1))));
}

export const FINANCE_PERIODS = ["month", "last_month", "3m", "6m", "year", "last_year", "all"] as const;
export type FinancePeriod = (typeof FINANCE_PERIODS)[number];

export function parsePeriod(raw: string | undefined): FinancePeriod {
  return (FINANCE_PERIODS as readonly string[]).includes(raw ?? "") ? (raw as FinancePeriod) : "month";
}

export const PERIOD_INFO: Record<FinancePeriod, { bn: string; en: string }> = {
  month: { bn: "এই মাস", en: "This month" },
  last_month: { bn: "গত মাস", en: "Last month" },
  "3m": { bn: "শেষ ৩ মাস", en: "Last 3 months" },
  "6m": { bn: "শেষ ৬ মাস", en: "Last 6 months" },
  year: { bn: "এই বছর", en: "This year" },
  last_year: { bn: "গত বছর", en: "Last year" },
  all: { bn: "শুরু থেকে এ পর্যন্ত", en: "All time" },
};

/**
 * The days a period covers: `from` inclusive, `to` exclusive, both YYYY-MM-DD; null means open.
 * "3m" and "6m" include the current month.
 */
export function periodDays(period: FinancePeriod, now: Date | number = Date.now()): { from: string | null; to: string | null } {
  const today = dayKeyOf(now);
  const monthStart = `${monthOf(today)}-01`;
  const yearStart = `${today.slice(0, 4)}-01-01`;
  switch (period) {
    case "month":
      return { from: monthStart, to: addMonths(monthStart, 1) };
    case "last_month":
      return { from: addMonths(monthStart, -1), to: monthStart };
    case "3m":
      return { from: addMonths(monthStart, -2), to: addMonths(monthStart, 1) };
    case "6m":
      return { from: addMonths(monthStart, -5), to: addMonths(monthStart, 1) };
    case "year":
      return { from: yearStart, to: addMonths(yearStart, 12) };
    case "last_year":
      return { from: addMonths(yearStart, -12), to: yearStart };
    case "all":
      return { from: null, to: null };
  }
}

/** The same period as Date bounds for queries. */
export function periodRange(period: FinancePeriod, now: Date | number = Date.now()): { gte?: Date; lt?: Date } {
  const { from, to } = periodDays(period, now);
  return { ...(from ? { gte: dateFromDayKey(from) } : {}), ...(to ? { lt: dateFromDayKey(to) } : {}) };
}

/** "2026-12-16" → "16/12/2026", in Bangla digits for Bangla. */
export function showDay(key: string | null, lang: Lang): string {
  if (!key) return "—";
  return localDigits(key.split("-").reverse().join("/"), lang);
}

export function daysLeftText(d: number, bn: boolean, n: (v: number) => string): string {
  if (d < 0) return bn ? `${n(-d)} দিন আগে শেষ` : `${-d} days overdue`;
  if (d === 0) return bn ? "আজ" : "Today";
  if (d === 1) return bn ? "কাল" : "Tomorrow";
  return bn ? `${n(d)} দিন বাকি` : `${d} days left`;
}

export function daysLeftVariant(d: number): "destructive" | "warning" | "muted" {
  if (d <= 1) return "destructive";
  if (d <= 7) return "warning";
  return "muted";
}
