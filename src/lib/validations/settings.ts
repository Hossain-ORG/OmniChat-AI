import { z } from "zod";
import { NOTIFICATION_TYPES } from "@/lib/notification-prefs";
import type { Lang } from "@/lib/i18n";
import { normalizeBdPhone } from "@/lib/utils";
import { optionalText, wholeNumber } from "./common";
import { CARD_BUTTON_TEXT_MAX } from "@/lib/card-buttons";
import { timeToMinutes } from "@/lib/schedule";

/** "HH:MM" from an <input type="time">. */
export function timeField(lang: Lang = "en") {
  return z
    .string()
    .trim()
    .refine((v) => timeToMinutes(v) !== null, lang === "bn" ? "সঠিক সময় দিন" : "Enter a valid time");
}

/** Quiet hours, shared by Settings and My account. */
export function quietHoursFields(lang: Lang = "en") {
  return { quietHoursEnabled: z.boolean(), quietHoursStart: timeField(lang), quietHoursEnd: timeField(lang) };
}

export const LANGUAGES = ["AUTO", "BANGLA", "BANGLISH", "ENGLISH"] as const;
export const BUSINESS_TYPES = ["PRODUCT_STORE", "SERVICE_BUSINESS", "BOTH", "CONTENT_CREATOR"] as const;
export const CUSTOMER_TONES = ["FRIENDLY", "FORMAL"] as const;
export const DISCOUNT_TYPES = ["AMOUNT", "PERCENT"] as const;

/** Every multi-line text box in Settings allows at most this many characters. */
export const SETTINGS_TEXT_MAX = 1500;
/** Short one-message texts (public comment reply, change handoff message). */
export const SHORT_TEXT_MAX = 300;

export function getSettingsSchema(lang: Lang = "en") {
  const bn = lang === "bn";
  const longText = (label: string) =>
    z
      .string()
      .trim()
      .max(SETTINGS_TEXT_MAX, bn ? `${label}: সর্বোচ্চ ১৫০০ অক্ষর লেখা যাবে` : `${label} must be at most ${SETTINGS_TEXT_MAX} characters`);
  const shortText = (label: string) =>
    z
      .string()
      .trim()
      .max(SHORT_TEXT_MAX, bn ? `${label}: সর্বোচ্চ ৩০০ অক্ষর লেখা যাবে` : `${label} must be at most ${SHORT_TEXT_MAX} characters`);
  return z.object({
    name: z
      .string()
      .trim()
      .min(2, bn ? "বিজনেসের নাম কমপক্ষে ২ অক্ষরের হতে হবে" : "Business name must be at least 2 characters")
      .max(80, bn ? "বিজনেসের নাম অনেক বড়" : "Business name is too long"),
    logoUrl: optionalText(500, "Logo URL").refine(
      (v) => v === "" || /^https?:\/\/\S+\.\S+$/i.test(v),
      bn ? "সঠিক http(s) ছবির URL দিন" : "Enter a valid http(s) image URL",
    ),
    businessType: z.enum(BUSINESS_TYPES, { errorMap: () => ({ message: bn ? "বিজনেসের ধরন বেছে নিন" : "Choose your business type" }) }),
    customerTone: z.enum(CUSTOMER_TONES, { errorMap: () => ({ message: bn ? "সম্ভাষণের ধরন বেছে নিন" : "Choose a greeting tone" }) }),
    language: z.enum(LANGUAGES, { errorMap: () => ({ message: bn ? "রিপ্লাইয়ের ভাষা বেছে নিন" : "Choose a reply language" }) }),
    businessDescription: longText(bn ? "বিজনেস সম্পর্কে" : "Description"),
    deliveryChargeInsideDhaka: wholeNumber(bn ? "ডেলিভারি চার্জ" : "Delivery charge", 100_000),
    deliveryChargeOutsideDhaka: wholeNumber(bn ? "ডেলিভারি চার্জ" : "Delivery charge", 100_000),
    deliveryOfferTitle: optionalText(80, bn ? "অফারের নাম" : "Offer title"),
    deliveryDiscountType: z.enum(DISCOUNT_TYPES),
    deliveryDiscount: wholeNumber(bn ? "ডেলিভারি ছাড়" : "Delivery discount", 100_000),
    deliveryDiscountEndsAt: z
      .string()
      .trim()
      .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), bn ? "সঠিক তারিখ দিন" : "Enter a valid date"),
    deliveryTimeInsideDhaka: z
      .string()
      .trim()
      .min(1, bn ? "ডেলিভারি সময়সীমা দিন" : "Delivery timeline is required")
      .max(80, bn ? "ডেলিভারি সময়সীমা অনেক বড়" : "Delivery timeline is too long"),
    deliveryTimeOutsideDhaka: z
      .string()
      .trim()
      .min(1, bn ? "ডেলিভারি সময়সীমা দিন" : "Delivery timeline is required")
      .max(80, bn ? "ডেলিভারি সময়সীমা অনেক বড়" : "Delivery timeline is too long"),
    serviceMode: optionalText(60, "Service mode"),
    serviceArea: optionalText(200, "Service area"),
    serviceHours: optionalText(120, "Service hours"),
    serviceOffDays: z.array(z.string().trim().min(1).max(20)).max(7),
    paymentPolicy: longText(bn ? "পেমেন্ট নিয়ম" : "Payment policy"),
    returnPolicy: longText(bn ? "রিটার্ন নিয়ম" : "Return policy"),
    supportPhone: optionalText(40, "Support phone").refine(
      (v) => v === "" || Boolean(normalizeBdPhone(v)),
      bn
        ? "সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX বা +88017XXXXXXXX)"
        : "Enter a valid Bangladeshi mobile number (e.g. 017XXXXXXXX or +88017XXXXXXXX)",
    ),
    fallbackMessage: optionalText(500, "Fallback message"),
    aiInstructions: longText(bn ? "অতিরিক্ত নির্দেশনা" : "Extra instructions"),
    aiEnabled: z.boolean(),
    commentPublicReply: z.boolean(),
    commentInboxMessage: z.boolean(),
    commentReplyTemplate: shortText(bn ? "পাবলিক রিপ্লাই" : "Reply template"),
    commentReplyCasual: z.boolean(),
    commentInfoInReply: z.boolean(),
    commentLike: z.boolean(),
    commentAutoHide: z.boolean(),
    aiReadImages: z.boolean(),
    aiReadVoice: z.boolean(),
    aiCanEditOrders: z.boolean(),
    aiCanEditBookings: z.boolean(),
    orderChangeHandoffMessage: shortText(bn ? "পরিবর্তনের মেসেজ" : "Order change message"),
    productCardButton: z.boolean(),
    productCardButtonText: z
      .string()
      .trim()
      .max(CARD_BUTTON_TEXT_MAX, bn ? "বাটনের লেখা সর্বোচ্চ ২০ অক্ষর (Messenger-এর সীমা)" : "Button text can be at most 20 characters (Messenger's limit)"),
    serviceCardButton: z.boolean(),
    serviceCardButtonText: z
      .string()
      .trim()
      .max(CARD_BUTTON_TEXT_MAX, bn ? "বাটনের লেখা সর্বোচ্চ ২০ অক্ষর (Messenger-এর সীমা)" : "Button text can be at most 20 characters (Messenger's limit)"),
    aiHoursEnabled: z.boolean(),
    aiHoursStart: timeField(lang),
    aiHoursEnd: timeField(lang),
    offHoursMessage: shortText(bn ? "বন্ধের সময়ের মেসেজ" : "Closed-hours message"),
    /** 0 = no daily limit */
    dailyCreditLimit: wholeNumber(bn ? "দৈনিক ক্রেডিট সীমা" : "Daily credit limit", 1_000_000),
    lowCreditThreshold: wholeNumber(bn ? "সতর্কবার্তার সীমা" : "Warning level", 1_000_000),
    mutedNotifications: z.array(z.enum(NOTIFICATION_TYPES)).max(NOTIFICATION_TYPES.length),
    ...quietHoursFields(lang),
  }).superRefine((v, ctx) => {
    if (v.aiHoursEnabled && v.aiHoursStart === v.aiHoursEnd) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["aiHoursEnd"],
        message: bn ? "শুরু আর শেষের সময় আলাদা দিন" : "Start and end must be different times",
      });
    }
    if (v.quietHoursEnabled && v.quietHoursStart === v.quietHoursEnd) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["quietHoursEnd"],
        message: bn ? "শুরু আর শেষের সময় আলাদা দিন" : "Start and end must be different times",
      });
    }
    if (v.deliveryDiscountType === "PERCENT" && v.deliveryDiscount > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["deliveryDiscount"],
        message: bn ? "শতাংশ ১০০-এর বেশি হতে পারবে না" : "Percentage can't be more than 100",
      });
    }
  });
}

export const settingsSchema = getSettingsSchema("en");
export type SettingsInput = z.infer<typeof settingsSchema>;
