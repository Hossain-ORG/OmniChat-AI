import { z } from "zod";

export const metaVerifyQuerySchema = z.object({
  "hub.mode": z.literal("subscribe"),
  "hub.verify_token": z.string().min(1).max(256),
  "hub.challenge": z.string().min(1).max(256),
});

const attachmentSchema = z.object({ type: z.string(), payload: z.object({ url: z.string().optional() }).passthrough().optional() }).passthrough();

const messagingEventSchema = z
  .object({
    sender: z.object({ id: z.string() }),
    recipient: z.object({ id: z.string() }),
    timestamp: z.number().optional(),
    message: z
      .object({
        mid: z.string(),
        text: z.string().optional(),
        is_echo: z.boolean().optional(),
        attachments: z.array(attachmentSchema).optional(),
        quick_reply: z.object({ payload: z.string() }).optional(),
      })
      .passthrough()
      .optional(),
    postback: z.object({ mid: z.string().optional(), title: z.string().optional(), payload: z.string().optional() }).passthrough().optional(),
  })
  .passthrough();

/** Webhook body for the `page` (Messenger) and `instagram` objects. Unknown fields are allowed. */
export const metaWebhookPayloadSchema = z
  .object({
    object: z.string(),
    entry: z
      .array(
        z
          .object({
            id: z.string(),
            time: z.number().optional(),
            messaging: z.array(messagingEventSchema).optional(),
            /** Page `feed` / Instagram `comments` change notifications. `value` is parsed per field later. */
            changes: z.array(z.object({ field: z.string(), value: z.unknown() }).passthrough()).optional(),
          })
          .passthrough(),
      )
      .optional(),
  })
  .passthrough();

/** Page webhook, field `feed`, item `comment` (Facebook post comments). */
export const facebookCommentChangeSchema = z
  .object({
    item: z.literal("comment"),
    verb: z.string(),
    comment_id: z.string(),
    post_id: z.string().optional(),
    parent_id: z.string().optional(),
    message: z.string().optional(),
    from: z.object({ id: z.string(), name: z.string().optional() }).passthrough(),
  })
  .passthrough();

/** Instagram webhook, field `comments`. */
export const instagramCommentChangeSchema = z
  .object({
    id: z.string(),
    text: z.string().optional(),
    parent_id: z.string().optional(),
    from: z.object({ id: z.string(), username: z.string().optional() }).passthrough(),
    media: z.object({ id: z.string() }).passthrough().optional(),
  })
  .passthrough();
