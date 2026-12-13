import { z } from "zod";
import type { Lang } from "@/lib/i18n";
import { normalizeBdPhone } from "@/lib/utils";

export function makeBillingSettingsSchema(lang: Lang = "en") {
  const bn = lang === "bn";
  return z.object({
    bkashNumber: z
      .string()
      .trim()
      .min(1, bn ? "বিকাশ নম্বর আবশ্যক" : "bKash number is required")
      .refine((v) => Boolean(normalizeBdPhone(v)), {
        message: bn ? "সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)" : "Enter a valid Bangladeshi phone number",
      }),
    bkashNote: z.string().trim().max(200, bn ? "সর্বোচ্চ ২০০ অক্ষর" : "Max 200 characters"),
  });
}

export const billingSettingsSchema = makeBillingSettingsSchema("en");
export type BillingSettingsInput = z.infer<typeof billingSettingsSchema>;

export function makeCreditPackageSchema(lang: Lang = "en") {
  const bn = lang === "bn";
  return z.object({
    id: z.string().optional(),
    name: z
      .string()
      .trim()
      .min(2, bn ? "প্যাকেজের নাম কমপক্ষে ২ অক্ষরের হতে হবে" : "Package name must be at least 2 characters")
      .max(60, bn ? "সর্বোচ্চ ৬০ অক্ষর" : "Max 60 characters"),
    amountBdt: z.coerce
      .number()
      .int(bn ? "পূর্ণ সংখ্যা দিন" : "Must be a whole number")
      .min(1, bn ? "মূল্য কমপক্ষে ১ টাকা হতে হবে" : "Price must be at least 1 BDT")
      .max(1_000_000, bn ? "মূল্য অনেক বেশি" : "Price is too high"),
    credits: z.coerce
      .number()
      .int(bn ? "পূর্ণ সংখ্যা দিন" : "Must be a whole number")
      .min(1, bn ? "ক্রেডিট কমপক্ষে ১ হতে হবে" : "Credits must be at least 1")
      .max(10_000_000, bn ? "ক্রেডিট অনেক বেশি" : "Credits too high"),
    isActive: z.boolean(),
    sortOrder: z.coerce.number().int().min(0).max(9999),
  });
}

export const creditPackageSchema = makeCreditPackageSchema("en");
export type CreditPackageInput = z.infer<typeof creditPackageSchema>;

export function makeTopupRequestSchema(lang: Lang = "en") {
  const bn = lang === "bn";
  return z.object({
    packageId: z.string().min(1, bn ? "একটি প্যাকেজ সিলেক্ট করুন" : "Select a package"),
    senderNumber: z
      .string()
      .trim()
      .refine((v) => v === "" || Boolean(normalizeBdPhone(v)), {
        message: bn ? "সঠিক বাংলাদেশি মোবাইল নম্বর দিন" : "Enter a valid Bangladeshi phone number",
      }),
    transactionId: z
      .string()
      .trim()
      .min(4, bn ? "সঠিক Transaction ID (TrxID) দিন" : "Enter a valid Transaction ID (TrxID)")
      .max(40, bn ? "Transaction ID সর্বোচ্চ ৪০ অক্ষর" : "Transaction ID max 40 characters"),
  });
}

export const topupRequestSchema = makeTopupRequestSchema("en");
export type TopupRequestInput = z.infer<typeof topupRequestSchema>;

export function makeReviewTopupSchema(lang: Lang = "en") {
  const bn = lang === "bn";
  return z
    .object({
      requestId: z.string().min(1),
      decision: z.enum(["APPROVED", "REJECTED"]),
      adminNote: z.string().trim().max(240, bn ? "সর্বোচ্চ ২৪০ অক্ষর" : "Max 240 characters").optional(),
    })
    .superRefine((data, ctx) => {
      if (data.decision === "REJECTED" && (!data.adminNote || data.adminNote.trim().length < 3)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["adminNote"],
          message: bn ? "বাতিলের কারণ উল্লেখ করা আবশ্যক (কমপক্ষে ৩ অক্ষর)" : "Rejection reason is required (min 3 characters)",
        });
      }
    });
}

export const reviewTopupSchema = makeReviewTopupSchema("en");
export type ReviewTopupInput = z.infer<typeof reviewTopupSchema>;

export function makeSupportSettingsSchema(lang: Lang = "en") {
  const bn = lang === "bn";
  const bdPhoneOrEmpty = z
    .string()
    .trim()
    .refine((v) => v === "" || Boolean(normalizeBdPhone(v)), {
      message: bn ? "সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)" : "Enter a valid Bangladeshi phone number",
    });

  return z.object({
    supportPhone: bdPhoneOrEmpty,
    whatsappNumber: bdPhoneOrEmpty,
    telegramHandle: z
      .string()
      .trim()
      .max(100, bn ? "সর্বোচ্চ ১০০ অক্ষর" : "Max 100 characters"),
    supportEmail: z
      .string()
      .trim()
      .refine((v) => v === "" || z.string().email().safeParse(v).success, {
        message: bn ? "সঠিক ইমেইল দিন" : "Enter a valid email",
      }),
    facebookUrl: socialUrl(bn, ["facebook.com", "fb.com", "fb.me"], "Facebook"),
    youtubeUrl: socialUrl(bn, ["youtube.com", "youtu.be"], "YouTube"),
    supportNote: z
      .string()
      .trim()
      .max(200, bn ? "সর্বোচ্চ ২০০ অক্ষর" : "Max 200 characters"),
    supportAiPrompt: z
      .string()
      .trim()
      .max(4000, bn ? "সর্বোচ্চ ৪,০০০ অক্ষর" : "Max 4000 characters"),
    announcementText: z
      .string()
      .trim()
      .max(300, bn ? "সর্বোচ্চ ৩০০ অক্ষর" : "Max 300 characters"),
    announcementActive: z.boolean(),
    aiBudgetUsd: z
      .string()
      .trim()
      .refine((v) => v === "" || (!Number.isNaN(Number(v)) && Number(v) >= 0 && Number(v) <= 100000), {
        message: bn ? "সঠিক USD পরিমাণ দিন (যেমন: 10 বা 300)" : "Enter a valid USD amount (e.g. 10 or 300)",
      }),
  });
}

/** Optional https link that must point at one of the given hosts (or their subdomains). */
function socialUrl(bn: boolean, hosts: string[], label: string) {
  return z
    .string()
    .trim()
    .max(300, bn ? "সর্বোচ্চ ৩০০ অক্ষর" : "Max 300 characters")
    .refine(
      (v) => {
        if (v === "") return true;
        try {
          const u = new URL(v);
          const host = u.hostname.replace(/^www\./, "").toLowerCase();
          return u.protocol === "https:" && hosts.some((h) => host === h || host.endsWith(`.${h}`));
        } catch {
          return false;
        }
      },
      { message: bn ? `সঠিক ${label} লিংক দিন (https:// দিয়ে শুরু)` : `Enter a valid ${label} link (starting with https://)` },
    );
}

export const supportSettingsSchema = makeSupportSettingsSchema("en");
export type SupportSettingsInput = z.infer<typeof supportSettingsSchema>;
