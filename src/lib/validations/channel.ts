import { z } from "zod";
import type { Lang } from "@/lib/i18n";
import { idSchema } from "./common";

export function getMetaChannelSchema(lang: Lang = "en") {
  const bn = lang === "bn";
  return z.object({
    type: z.enum(["MESSENGER", "INSTAGRAM"], {
      errorMap: () => ({ message: bn ? "Messenger বা Instagram বেছে নিন" : "Choose Messenger or Instagram" }),
    }),
    name: z
      .string()
      .trim()
      .min(2, bn ? "নাম কমপক্ষে ২ অক্ষরের হতে হবে" : "Display name must be at least 2 characters")
      .max(80, bn ? "নাম অনেক বড়" : "Display name is too long"),
    externalId: z
      .string()
      .trim()
      .regex(
        /^\d{5,25}$/,
        bn
          ? "সঠিক সংখ্যাসূচক Instagram Business Account ID দিন (শুধু সংখ্যা)"
          : "Must be the numeric Page ID / Instagram account ID (digits only)",
      ),
    accessToken: z
      .string()
      .trim()
      .min(20, bn ? "সম্পূর্ণ Access Token পেস্ট করুন" : "Paste the full Page / Instagram access token")
      .max(1000, bn ? "টোকেন অনেক বড়" : "Token is too long")
      .regex(/^\S+$/, bn ? "টোকেনে কোনো স্পেস থাকা যাবে না" : "Token must not contain spaces"),
  });
}

export const metaChannelSchema = getMetaChannelSchema("en");
export type MetaChannelInput = z.infer<typeof metaChannelSchema>;

export const channelIdSchema = z.object({ id: idSchema });
