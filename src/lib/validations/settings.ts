import { z } from "zod";
import { optionalText, wholeNumber } from "./common";

export const LANGUAGES = ["AUTO", "BANGLA", "BANGLISH", "ENGLISH"] as const;

export const settingsSchema = z.object({
  name: z.string().trim().min(2, "Business name must be at least 2 characters").max(80, "Business name is too long"),
  language: z.enum(LANGUAGES, { errorMap: () => ({ message: "Choose a reply language" }) }),
  businessDescription: optionalText(1500, "Description"),
  deliveryChargeInsideDhaka: wholeNumber("Delivery charge", 100_000),
  deliveryChargeOutsideDhaka: wholeNumber("Delivery charge", 100_000),
  paymentPolicy: optionalText(1000, "Payment policy"),
  returnPolicy: optionalText(1000, "Return policy"),
  aiInstructions: optionalText(2000, "AI instructions"),
  aiEnabled: z.boolean(),
  commentPublicReply: z.boolean(),
  commentInboxMessage: z.boolean(),
  commentReplyTemplate: optionalText(300, "Reply template"),
});
export type SettingsInput = z.infer<typeof settingsSchema>;
