import { z } from "zod";
import { idSchema } from "./common";

export const metaChannelSchema = z.object({
  type: z.enum(["MESSENGER", "INSTAGRAM"], { errorMap: () => ({ message: "Choose Messenger or Instagram" }) }),
  name: z.string().trim().min(2, "Display name must be at least 2 characters").max(80, "Display name is too long"),
  externalId: z
    .string()
    .trim()
    .regex(/^\d{5,25}$/, "Must be the numeric Page ID / Instagram account ID (digits only)"),
  accessToken: z
    .string()
    .trim()
    .min(20, "Paste the full Page access token")
    .max(1000, "Token is too long")
    .regex(/^\S+$/, "Token must not contain spaces"),
});
export type MetaChannelInput = z.infer<typeof metaChannelSchema>;

export const channelIdSchema = z.object({ id: idSchema });
