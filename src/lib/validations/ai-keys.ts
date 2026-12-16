import { z } from "zod";
import type { Lang } from "@/lib/i18n";
import { AI_KEY_PURPOSES, AI_PROVIDER_IDS, providerNeedsModel } from "@/lib/ai-providers";

export function makeAiKeySchema(lang: Lang = "en") {
  const bn = lang === "bn";
  // Optional whole number; an empty box (NaN from NumberInput) means "not set".
  const limit = z.preprocess(
    (v) => (v === "" || v === undefined || v === null || (typeof v === "number" && Number.isNaN(v)) ? null : v),
    z
      .number({ invalid_type_error: bn ? "সংখ্যা দিন" : "Enter a number" })
      .int(bn ? "পূর্ণ সংখ্যা দিন" : "Must be a whole number")
      .min(1, bn ? "কমপক্ষে ১" : "At least 1")
      .max(1_000_000_000, bn ? "অনেক বড় সংখ্যা" : "Too large")
      .nullable(),
  );
  return z
    .object({
      id: z.string().optional(),
      label: z
        .string()
        .trim()
        .min(2, bn ? "নাম কমপক্ষে ২ অক্ষরের দিন" : "Name must be at least 2 characters")
        .max(60, bn ? "সর্বোচ্চ ৬০ অক্ষর" : "Max 60 characters"),
      accountEmail: z
        .string()
        .trim()
        .max(120, bn ? "সর্বোচ্চ ১২০ অক্ষর" : "Max 120 characters")
        .refine((v) => v === "" || z.string().email().safeParse(v).success, {
          message: bn ? "সঠিক ইমেইল দিন" : "Enter a valid email",
        }),
      provider: z.enum(AI_PROVIDER_IDS, { errorMap: () => ({ message: bn ? "প্রোভাইডার বেছে নিন" : "Choose a provider" }) }),
      model: z.string().trim().max(100, bn ? "সর্বোচ্চ ১০০ অক্ষর" : "Max 100 characters"),
      baseUrl: z
        .string()
        .trim()
        .max(300, bn ? "সর্বোচ্চ ৩০০ অক্ষর" : "Max 300 characters")
        .refine((v) => v === "" || /^https:\/\/[^\s]+$/i.test(v), {
          message: bn ? "https:// দিয়ে শুরু হওয়া সঠিক URL দিন" : "Enter a valid https:// URL",
        }),
      purpose: z.enum(AI_KEY_PURPOSES),
      priority: z.coerce
        .number({ invalid_type_error: bn ? "সংখ্যা দিন" : "Enter a number" })
        .int(bn ? "পূর্ণ সংখ্যা দিন" : "Must be a whole number")
        .min(1, bn ? "কমপক্ষে ১" : "At least 1")
        .max(999, bn ? "সর্বোচ্চ ৯৯৯" : "At most 999"),
      apiKey: z
        .string()
        .trim()
        .max(500, bn ? "key অনেক লম্বা" : "Key is too long")
        .refine((v) => v === "" || (v.length >= 10 && !/\s/.test(v)), {
          message: bn ? "সঠিক API key দিন" : "Enter a valid API key",
        }),
      enabled: z.boolean(),
      rpmLimit: limit,
      rpdLimit: limit,
      tpmLimit: limit,
      tpdLimit: limit,
    })
    .superRefine((v, ctx) => {
      if (!v.id && !v.apiKey) {
        ctx.addIssue({ code: "custom", path: ["apiKey"], message: bn ? "API key দিন" : "API key is required" });
      }
      if (providerNeedsModel(v.provider) && !v.model) {
        ctx.addIssue({ code: "custom", path: ["model"], message: bn ? "এই প্রোভাইডারের জন্য মডেলের নাম দিন" : "This provider needs a model name" });
      }
      if (v.provider === "custom" && !v.baseUrl) {
        ctx.addIssue({ code: "custom", path: ["baseUrl"], message: bn ? "Base URL দিন" : "Base URL is required" });
      }
    });
}

export const aiKeySchema = makeAiKeySchema("en");
export type AiKeyInput = z.input<typeof aiKeySchema>;
