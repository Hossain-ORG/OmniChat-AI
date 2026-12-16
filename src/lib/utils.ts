import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge Tailwind classes (shadcn/ui convention). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
export function formatMoney(amount: number, currency = "BDT"): string {
  const formatted = new Intl.NumberFormat("en-IN").format(amount);
  return currency === "BDT" ? `৳${formatted}` : `${formatted} ${currency}`;
}

export function formatDateTime(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka",
  })
    .format(date)
    .replace(/\b(am|pm)\b/gi, (m) => m.toUpperCase());
}

export function timeAgo(date: Date): string {
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";

/** Convert Bangla digits (০-৯) to ASCII digits. */
export function toEnglishDigits(input: string): string {
  return input.replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)));
}

/**
 * Normalise a Bangladeshi mobile number to `+8801XXXXXXXXX`.
 * Accepts Bangla digits, spaces, dashes, with or without +88 / 880 prefixes. Returns null when invalid.
 */
export function normalizeBdPhone(raw: string): string | null {
  let digits = toEnglishDigits(raw).replace(/\D/g, "");
  if (digits.startsWith("880") && digits.length === 13) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith("1")) digits = `0${digits}`;
  return /^01[3-9]\d{8}$/.test(digits) ? `+88${digits}` : null;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Split long text into chunks (on paragraph/sentence boundaries when possible). */
export function chunkText(text: string, max: number): string[] {
  const chunks: string[] = [];
  let remaining = text.trim();
  while (remaining.length > max) {
    const window = remaining.slice(0, max);
    // `cut` is the exclusive end index of the chunk, so every chunk is at most `max` chars.
    let cut = Math.max(window.lastIndexOf("\n"), window.lastIndexOf(". ") + 1, window.lastIndexOf("। ") + 1);
    if (cut < max * 0.5) cut = window.lastIndexOf(" ");
    if (cut <= 0) cut = max;
    chunks.push(remaining.slice(0, cut).trim());
    remaining = remaining.slice(cut).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-IN").format(value);
}

export function initials(name: string | null | undefined): string {
  const cleaned = name?.trim().replace(/^[^\p{L}\p{N}]+/u, "");
  if (!cleaned) return "?";
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const seg = new Intl.Segmenter("bn", { granularity: "grapheme" });
    const first = seg.segment(cleaned)[Symbol.iterator]().next().value?.segment;
    if (first) return first.toUpperCase();
  }
  return Array.from(cleaned)[0]?.toUpperCase() ?? "?";
}

const DHAKA_MONTH_YEAR = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Dhaka",
  month: "2-digit",
  year: "2-digit",
});

/**
 * Customer-facing order/booking code: MMYY + the workspace's running number padded to 5 digits,
 * e.g. the 100th order placed in January 2027 → 012700100. Month/year come from when the record
 * was created (Bangladesh time); the running number keeps counting and never resets.
 */
function formatSequenceCode(sequence: number, createdAt: Date | string): string {
  const parts = DHAKA_MONTH_YEAR.formatToParts(new Date(createdAt));
  const mm = parts.find((p) => p.type === "month")?.value ?? "00";
  const yy = parts.find((p) => p.type === "year")?.value ?? "00";
  return `${mm}${yy}${String(Math.max(0, sequence)).padStart(5, "0")}`;
}

export function formatOrderCode(orderNumber: number, createdAt: Date | string): string {
  return formatSequenceCode(orderNumber, createdAt);
}

export function formatBookingCode(bookingNumber: number, createdAt: Date | string): string {
  return formatSequenceCode(bookingNumber, createdAt);
}

/**
 * Running number from what a merchant typed in search: a full code (122600002) → 2, a bare
 * number (2, #00002) → 2, an old-style code (ORD_000002) → 2.
 */
export function parseSequenceFromCode(digits: string): number {
  if (!/^\d+$/.test(digits)) return Number.NaN;
  return digits.length === 9 ? Number(digits.slice(4)) : Number(digits);
}

/** wa.me link for a Bangladeshi number ("017…" → "88017…"). */
export function waLink(n: string): string {
  const d = n.replace(/\D/g, "");
  return `https://wa.me/${d.startsWith("0") ? `88${d}` : d}`;
}
