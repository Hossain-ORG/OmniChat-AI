import { z } from "zod";
import { optionalText, wholeNumber } from "./common";

export const LANGUAGES = ["AUTO", "BANGLA", "BANGLISH", "ENGLISH"] as const;
export const BUSINESS_TYPES = ["PRODUCT_STORE", "SERVICE_BUSINESS"] as const;
export const CUSTOMER_TONES = ["FRIENDLY", "FORMAL"] as const;

export const settingsSchema = z.object({
  name: z.string().trim().min(2, "Business name must be at least 2 characters").max(80, "Business name is too long"),
  logoUrl: optionalText(500, "Logo URL").refine((v) => v === "" || /^https?:\/\/\S+\.\S+$/i.test(v), "Enter a valid http(s) image URL"),
  businessType: z.enum(BUSINESS_TYPES, { errorMap: () => ({ message: "Choose your business type" }) }),
  customerTone: z.enum(CUSTOMER_TONES, { errorMap: () => ({ message: "Choose a greeting tone" }) }),
  language: z.enum(LANGUAGES, { errorMap: () => ({ message: "Choose a reply language" }) }),
  businessDescription: optionalText(1500, "Description"),
  deliveryChargeInsideDhaka: wholeNumber("Delivery charge", 100_000),
  deliveryChargeOutsideDhaka: wholeNumber("Delivery charge", 100_000),
  deliveryTimeInsideDhaka: z.string().trim().min(1, "Delivery timeline is required").max(80, "Delivery timeline is too long"),
  deliveryTimeOutsideDhaka: z.string().trim().min(1, "Delivery timeline is required").max(80, "Delivery timeline is too long"),
  paymentPolicy: optionalText(1000, "Payment policy"),
  returnPolicy: optionalText(1000, "Return policy"),
  supportPhone: optionalText(40, "Support phone"),
  fallbackMessage: optionalText(500, "Fallback message"),
  aiInstructions: optionalText(2000, "AI instructions"),
  aiEnabled: z.boolean(),
  commentPublicReply: z.boolean(),
  commentInboxMessage: z.boolean(),
  commentReplyTemplate: optionalText(300, "Reply template"),
});
export type SettingsInput = z.infer<typeof settingsSchema>;
