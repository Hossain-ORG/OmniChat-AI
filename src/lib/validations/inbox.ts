import { z } from "zod";
import { idSchema } from "./common";

export const agentReplySchema = z.object({
  conversationId: idSchema,
  text: z.string().trim().min(1, "Write a message first").max(2000, "Message is too long (max 2000 characters)"),
});
export type AgentReplyInput = z.infer<typeof agentReplySchema>;

export const takeoverSchema = z.object({ conversationId: idSchema, enabled: z.boolean() });
