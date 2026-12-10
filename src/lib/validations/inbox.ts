import { z } from "zod";
import { idSchema } from "./common";

export const agentReplySchema = z
  .object({
    conversationId: idSchema,
    text: z.string().trim().max(2000, "Message is too long (max 2000 characters)"),
    imageUrls: z.array(z.string().url()).max(3),
    audioUrls: z.array(z.string().url()).max(2),
  })
  .refine((v) => v.text.length > 0 || v.imageUrls.length > 0 || v.audioUrls.length > 0, {
    path: ["text"],
    message: "Write a message, attach an image, or record a voice note",
  });
export type AgentReplyInput = z.infer<typeof agentReplySchema>;

export const takeoverSchema = z.object({ conversationId: idSchema, enabled: z.boolean() });
