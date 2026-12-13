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

/**
 * Customer-facing order code, e.g. ORD_000042. The prefix is fixed on purpose: deriving it from the
 * business name made every existing order code change whenever the merchant renamed the business.
 */
export function formatOrderCode(orderNumber: number): string {
  return `ORD_${String(Math.max(0, orderNumber)).padStart(6, "0")}`;
}
