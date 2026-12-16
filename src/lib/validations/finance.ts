import { z } from "zod";
import type { Lang } from "@/lib/i18n";
import { FINANCE_CATEGORIES, RENEWAL_CYCLES, dayKeyOf, isValidDayKey } from "@/lib/finance-shared";

const nanToUndefined = (v: unknown) => (typeof v === "number" && Number.isNaN(v) ? undefined : v);

function parts(bn: boolean) {
  const amount = z.preprocess(
    nanToUndefined,
    z
      .number({ required_error: bn ? "টাকার পরিমাণ দিন" : "Enter the amount", invalid_type_error: bn ? "সংখ্যা দিন" : "Enter a number" })
      .int(bn ? "পূর্ণ সংখ্যা দিন" : "Must be a whole number")
      .min(1, bn ? "কমপক্ষে ১ টাকা" : "At least 1 taka")
      .max(100_000_000, bn ? "অনেক বড় অঙ্ক" : "Too large"),
  );
  // Typed as text so cents work: "12.99" or "" (not set).
  const usd = z
    .string()
    .trim()
    .max(14)
    .refine((v) => v === "" || (/^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0 && Number(v) <= 10_000_000), {
      message: bn ? "সঠিক ডলার দিন, যেমন 12.99" : "Enter dollars like 12.99",
    });
  const day = (required: string) =>
    z
      .string()
      .trim()
      .refine((v) => isValidDayKey(v), { message: required });
  /** A day that has already happened (today in Bangladesh at the latest). */
  const pastDay = (required: string) =>
    day(required).refine((v) => v <= dayKeyOf(), { message: bn ? "ভবিষ্যতের তারিখ দেওয়া যাবে না" : "The date can't be in the future" });
  const optionalDay = z
    .string()
    .trim()
    .refine((v) => v === "" || isValidDayKey(v), { message: bn ? "সঠিক তারিখ দিন" : "Enter a valid date" });
  const text = (max: number) => z.string().trim().max(max, bn ? `সর্বোচ্চ ${max} অক্ষর` : `Max ${max} characters`);
  const title = z
    .string()
    .trim()
    .min(2, bn ? "নাম কমপক্ষে ২ অক্ষরের দিন" : "At least 2 characters")
    .max(100, bn ? "সর্বোচ্চ ১০০ অক্ষর" : "Max 100 characters");
  return { amount, usd, day, pastDay, optionalDay, text, title };
}

export function makeExpenseSchema(lang: Lang = "en") {
  const bn = lang === "bn";
  const p = parts(bn);
  return z
    .object({
      id: z.string().optional(),
      title: p.title,
      category: z.enum(FINANCE_CATEGORIES, { errorMap: () => ({ message: bn ? "ধরন বেছে নিন" : "Choose a category" }) }),
      vendor: p.text(80),
      amountBdt: p.amount,
      usdAmount: p.usd,
      note: p.text(500),
      paidAt: p.pastDay(bn ? "কবে কিনেছেন সেই তারিখ দিন" : "Enter the payment date"),
      renewCycle: z.enum(RENEWAL_CYCLES),
      renewsAt: p.optionalDay,
    })
    .superRefine((v, ctx) => {
      if (v.renewCycle === "NONE") return;
      if (!v.renewsAt) {
        ctx.addIssue({ code: "custom", path: ["renewsAt"], message: bn ? "পরের রিনিউয়ের তারিখ দিন" : "Enter the next renewal date" });
      } else if (v.renewsAt <= v.paidAt) {
        ctx.addIssue({ code: "custom", path: ["renewsAt"], message: bn ? "রিনিউয়ের তারিখ কেনার তারিখের পরে হতে হবে" : "Must be after the payment date" });
      }
    });
}
export type ExpenseInput = z.input<ReturnType<typeof makeExpenseSchema>>;

/** Paying for the next period of a recurring item. */
export function makeRenewSchema(lang: Lang = "en") {
  const bn = lang === "bn";
  const p = parts(bn);
  return z
    .object({
      id: z.string().min(1),
      amountBdt: p.amount,
      usdAmount: p.usd,
      paidAt: p.pastDay(bn ? "কবে টাকা দিলেন সেই তারিখ দিন" : "Enter the payment date"),
      renewsAt: p.optionalDay,
      note: p.text(500),
    })
    .superRefine((v, ctx) => {
      if (v.renewsAt && v.renewsAt <= v.paidAt) {
        ctx.addIssue({ code: "custom", path: ["renewsAt"], message: bn ? "পরের রিনিউ পেমেন্টের তারিখের পরে হতে হবে" : "Must be after the payment date" });
      }
    });
}
export type RenewInput = z.input<ReturnType<typeof makeRenewSchema>>;

export function makeIncomeSchema(lang: Lang = "en") {
  const bn = lang === "bn";
  const p = parts(bn);
  return z.object({
    id: z.string().optional(),
    title: p.title,
    source: p.text(80),
    amountBdt: p.amount,
    note: p.text(500),
    receivedAt: p.pastDay(bn ? "কবে পেয়েছেন সেই তারিখ দিন" : "Enter the date received"),
  });
}
export type IncomeInput = z.input<ReturnType<typeof makeIncomeSchema>>;
