/**
 * Time-of-day helpers for business hours, quiet hours and the daily credit limit.
 * Times are minutes after midnight, Bangladesh time (UTC+6, no daylight saving).
 * Safe to import on the client and the server.
 */

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Minutes after midnight in Bangladesh right now (0–1439). */
export function dhakaMinutesNow(now: Date = new Date()): number {
  const ms = (now.getTime() + DHAKA_OFFSET_MS) % DAY_MS;
  return Math.floor(ms / 60_000);
}

/** The moment today's Bangladesh day began (00:00 BST), as a Date. */
export function dhakaDayStart(now: Date = new Date()): Date {
  const local = now.getTime() + DHAKA_OFFSET_MS;
  return new Date(local - (local % DAY_MS) - DHAKA_OFFSET_MS);
}

/** "YYYY-MM-DD" of the Bangladesh day, for once-a-day notification keys. */
export function dhakaDateKey(now: Date = new Date()): string {
  return new Date(now.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Is `minute` inside [start, end)? A window whose end is before its start runs past midnight
 * (22:00–08:00). start === end means the whole day.
 */
export function inTimeWindow(start: number, end: number, minute: number = dhakaMinutesNow()): boolean {
  if (start === end) return true;
  return start < end ? minute >= start && minute < end : minute >= start || minute < end;
}

/** 540 → "09:00" (the value an <input type="time"> uses). */
export function minutesToTime(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** "09:30" → 570; null when the text is not a valid time. */
export function timeToMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}

/** 1320 → "10:00 PM" / "রাত ১০:০০" for help text. */
export function formatClock(minutes: number, lang: "bn" | "en"): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, "0");
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  if (lang === "en") return `${h12}:${mm} ${h24 < 12 ? "AM" : "PM"}`;
  const part = h24 < 4 ? "রাত" : h24 < 12 ? "সকাল" : h24 < 15 ? "দুপুর" : h24 < 18 ? "বিকেল" : h24 < 20 ? "সন্ধ্যা" : "রাত";
  const bnDigits = (s: string) => s.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);
  return `${part} ${bnDigits(`${h12}:${mm}`)}`;
}
