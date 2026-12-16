import { createHmac, timingSafeEqual } from "node:crypto";
import { storedCardLabel } from "@/lib/card-buttons";
import type { ChannelType } from "@prisma/client";
import type { z } from "zod";
import { env } from "@/lib/env";
import {
  facebookCommentChangeSchema,
  instagramCommentChangeSchema,
  type metaWebhookPayloadSchema,
} from "@/lib/validations/meta";
import { chunkText } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Webhook payload types (subset used by Messenger + Instagram messaging)
// ---------------------------------------------------------------------------

export type MetaWebhookPayload = z.infer<typeof metaWebhookPayloadSchema>;
type MetaAttachment = { type: string; payload?: { url?: string; sticker_id?: number | string } };

export interface NormalizedMetaEvent {
  channelType: Extract<ChannelType, "MESSENGER" | "INSTAGRAM">;
  /** Page id (Messenger) or Instagram account id (Instagram) that received the message */
  accountId: string;
  senderId: string;
  messageId: string;
  text: string;
  imageUrls?: string[];
  stickerUrls?: string[];
  audioUrls?: string[];
  postbackProductId?: string;
}

// ---------------------------------------------------------------------------
// Signature verification
// ---------------------------------------------------------------------------

/** Verify `X-Hub-Signature-256: sha256=<hex>` against the raw request body. */
export function verifyMetaSignature(rawBody: string, signatureHeader: string | null, appSecret: string): boolean {
  if (!signatureHeader?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex"), "utf8");
  const received = Buffer.from(signatureHeader.slice("sha256=".length), "utf8");
  return expected.length === received.length && timingSafeEqual(expected, received);
}

// ---------------------------------------------------------------------------
// Event normalisation
// ---------------------------------------------------------------------------

function describeAttachments(attachments: MetaAttachment[] | undefined): string {
  if (!attachments || attachments.length === 0) return "";
  return attachments.map((a) => `[Customer sent ${a.type === "image" ? "an image" : `a ${a.type}`}]`).join(" ");
}

export function parseMetaEvents(payload: MetaWebhookPayload): NormalizedMetaEvent[] {
  if (payload.object !== "page" && payload.object !== "instagram") return [];
  const channelType = payload.object === "instagram" ? "INSTAGRAM" : "MESSENGER";
  const events: NormalizedMetaEvent[] = [];

  for (const entry of payload.entry ?? []) {
    for (const event of entry.messaging ?? []) {
      if (event.message?.is_echo) continue; // our own outgoing messages
      const accountId = event.recipient?.id ?? entry.id;
      const senderId = event.sender?.id;
      if (!senderId || senderId === accountId) continue;

      if (event.message) {
        const attachments = event.message.attachments ?? [];
        const stickerUrls = attachments
          .filter(
            (a) =>
              (a.type === "sticker" || Boolean(a.payload?.sticker_id)) &&
              typeof a.payload?.url === "string" &&
              a.payload.url.length > 0,
          )
          .map((a) => a.payload!.url!);
        const imageUrls = attachments
          .filter(
            (a) =>
              a.type === "image" &&
              !a.payload?.sticker_id &&
              typeof a.payload?.url === "string" &&
              a.payload.url.length > 0,
          )
          .map((a) => a.payload!.url!);
        const audioUrls = attachments
          .filter((a) => a.type === "audio" && typeof a.payload?.url === "string" && a.payload.url.length > 0)
          .map((a) => a.payload!.url!);
        const nonAudioOrStickerAttachments = attachments.filter(
          (a) => a.type !== "audio" && a.type !== "sticker" && !a.payload?.sticker_id,
        );
        const text = [
          event.message.text?.trim(),
          stickerUrls.length > 0 ? "[Customer sent a sticker]" : "",
          audioUrls.length > 0 ? "[Customer sent a voice message]" : "",
          describeAttachments(nonAudioOrStickerAttachments),
        ]
          .filter(Boolean)
          .join(" ")
          .trim();
        if (!text && audioUrls.length === 0 && stickerUrls.length === 0) continue;
        events.push({ channelType, accountId, senderId, messageId: event.message.mid, text, imageUrls, stickerUrls, audioUrls });
      } else if (event.postback) {
        const title = (event.postback.title ?? "").trim();
        const payload = (event.postback.payload ?? "").trim();
        let text = title || payload;
        let postbackProductId: string | undefined;
        if (payload.startsWith("ORDER_PRODUCT:")) {
          text = title || "এটি নিতে চাই";
          postbackProductId = payload.slice("ORDER_PRODUCT:".length);
        } else if (payload.startsWith("DETAILS_PRODUCT:")) {
          text = title || "বিস্তারিত";
          postbackProductId = payload.slice("DETAILS_PRODUCT:".length);
        } else if (payload.startsWith("BOOK_SERVICE:")) {
          text = title || "বুক করতে চাই";
          postbackProductId = payload.slice("BOOK_SERVICE:".length);
        } else if (payload.startsWith("DETAILS_SERVICE:")) {
          text = title || "বিস্তারিত";
          postbackProductId = payload.slice("DETAILS_SERVICE:".length);
        }
        if (!text) continue;
        events.push({
          channelType,
          accountId,
          senderId,
          messageId: event.postback.mid ?? `postback_${senderId}_${event.timestamp ?? Date.now()}`,
          text,
          postbackProductId,
        });
      }
    }
  }
  return events;
}

export interface NormalizedMetaDotCommand {
  channelType: Extract<ChannelType, "MESSENGER" | "INSTAGRAM">;
  accountId: string;
  recipientId: string;
  messageId: string;
}

/**
 * Detect when a Page admin/owner sends a single "." message from Meta Business Suite /
 * Messenger / Instagram (echo message) to toggle 1-hour AI pause for that customer.
 */
export function parseMetaEchoDotCommands(payload: MetaWebhookPayload): NormalizedMetaDotCommand[] {
  if (payload.object !== "page" && payload.object !== "instagram") return [];
  const channelType = payload.object === "instagram" ? "INSTAGRAM" : "MESSENGER";
  const commands: NormalizedMetaDotCommand[] = [];

  for (const entry of payload.entry ?? []) {
    for (const event of entry.messaging ?? []) {
      const accountId = entry.id;
      const isEcho = Boolean(event.message?.is_echo) || event.sender?.id === accountId;
      if (!isEcho) continue;
      if (event.message?.text?.trim() !== ".") continue;
      const recipientId = event.recipient?.id;
      if (!recipientId || recipientId === accountId) continue;

      commands.push({
        channelType,
        accountId,
        recipientId,
        messageId: event.message.mid,
      });
    }
  }
  return commands;
}

export interface NormalizedMetaOwnerEcho {
  channelType: Extract<ChannelType, "MESSENGER" | "INSTAGRAM">;
  accountId: string;
  /** The customer the Page/account wrote to. */
  customerId: string;
  messageId: string;
  text: string;
  /** Set when an app (ours or another tool) sent it; absent for replies typed in Facebook/Instagram. */
  appId: string | null;
}

/**
 * Text messages the Page/Instagram account itself sent (echo events). Our own sends echo back too;
 * the webhook drops those by app id, message id and content before storing the rest as owner replies.
 */
export function parseMetaOwnerEchoes(payload: MetaWebhookPayload): NormalizedMetaOwnerEcho[] {
  if (payload.object !== "page" && payload.object !== "instagram") return [];
  const channelType = payload.object === "instagram" ? "INSTAGRAM" : "MESSENGER";
  const echoes: NormalizedMetaOwnerEcho[] = [];
  for (const entry of payload.entry ?? []) {
    for (const event of entry.messaging ?? []) {
      if (!event.message?.is_echo) continue;
      const text = event.message.text?.trim();
      const customerId = event.recipient?.id;
      if (!text || text === "." || !customerId || customerId === entry.id) continue;
      const appId = (event.message as { app_id?: unknown }).app_id;
      echoes.push({
        channelType,
        accountId: event.sender?.id ?? entry.id,
        customerId,
        messageId: event.message.mid,
        text,
        appId: appId === undefined || appId === null ? null : String(appId),
      });
    }
  }
  return echoes;
}

export interface NormalizedMetaComment {
  channelType: Extract<ChannelType, "MESSENGER" | "INSTAGRAM">;
  /** Page id (Facebook) or Instagram account id that owns the post */
  accountId: string;
  commentId: string;
  postId: string | null;
  authorId: string;
  /** Facebook display name, or Instagram username */
  authorName: string | null;
  text: string;
}

/**
 * Extract new comments from `feed` (Facebook Page) and `comments` (Instagram) change events.
 * Comments written by the Page / account itself are dropped, so our own replies never loop.
 */
export function parseMetaComments(payload: MetaWebhookPayload): NormalizedMetaComment[] {
  if (payload.object !== "page" && payload.object !== "instagram") return [];
  const comments: NormalizedMetaComment[] = [];

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (payload.object === "page" && change.field === "feed") {
        const parsed = facebookCommentChangeSchema.safeParse(change.value);
        if (!parsed.success) {
          const val = change.value as { item?: string } | null;
          if (val?.item === "comment") {
            console.warn("[meta-webhook] Comment payload failed schema:", JSON.stringify(change.value).slice(0, 400));
          }
          continue; // likes, posts, reactions, ...
        }
        const v = parsed.data;
        const text = v.message?.trim();
        if (v.verb !== "add" || !text || v.from.id === entry.id) continue;
        comments.push({
          channelType: "MESSENGER",
          accountId: entry.id,
          commentId: v.comment_id,
          postId: v.post_id ?? null,
          authorId: v.from.id,
          authorName: v.from.name ?? null,
          text,
        });
      } else if (payload.object === "instagram" && change.field === "comments") {
        const parsed = instagramCommentChangeSchema.safeParse(change.value);
        if (!parsed.success) continue;
        const v = parsed.data;
        const text = v.text?.trim();
        if (!text || v.from.id === entry.id) continue;
        comments.push({
          channelType: "INSTAGRAM",
          accountId: entry.id,
          commentId: v.id,
          postId: v.media?.id ?? null,
          authorId: v.from.id,
          authorName: v.from.username ?? null,
          text,
        });
      }
    }
  }
  return comments;
}

// ---------------------------------------------------------------------------
// Graph API helpers
// ---------------------------------------------------------------------------

function graphUrl(path: string, accessToken: string, params: Record<string, string> = {}): string {
  const host = accessToken.startsWith("IG") ? "graph.instagram.com" : "graph.facebook.com";
  const url = new URL(`https://${host}/${env.metaGraphVersion}/${path.replace(/^\//, "")}`);
  url.searchParams.set("access_token", accessToken);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}

export class MetaApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

async function graphFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
  const body = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) {
    throw new MetaApiError(body.error?.message ?? `Meta Graph API error (${res.status})`, res.status, body);
  }
  return body;
}

/**
 * Send a text reply through the Meta Send API (works for Messenger and for Instagram
 * accounts linked to a Facebook Page, using the Page access token).
 * Long messages are split into chunks (Messenger: 2000 chars, Instagram: 1000 chars).
 * Returns the id of the last sent message.
 */
/** Send a Messenger typing indicator ("typing_on" | "typing_off" | "mark_seen"). Best-effort; never throws. */
export async function sendMetaSenderAction(params: {
  channelType: "MESSENGER" | "INSTAGRAM";
  accessToken: string;
  recipientId: string;
  action: "typing_on" | "typing_off" | "mark_seen";
}): Promise<void> {
  // Instagram supports mark_seen / typing_on / typing_off too.
  try {
    await graphFetch(graphUrl("me/messages", params.accessToken), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipient: { id: params.recipientId },
        sender_action: params.action,
      }),
    });
  } catch {
    // Best-effort typing indicator
  }
}

export interface MetaProductCard {
  id: string;
  title: string;
  priceText: string;
  stock: number;
  imageUrl?: string | null;
  kind?: "PRODUCT" | "SERVICE";
  duration?: string | null;
  /** Page on the merchant's website (website chat cards link to it). */
  productUrl?: string | null;
  /** Main button text from Settings; null = the merchant hid it; missing = default (see card-buttons.ts). */
  actionLabel?: string | null;
}

/**
 * Meta's Send API only accepts certain formats: images must be JPEG/PNG/GIF (uploads are stored as
 * WebP) and Instagram audio must be AAC/M4A/WAV/MP4 (uploads are MP3). Cloudinary converts on the
 * fly from the file extension, so swap the extension; other hosts are passed through unchanged.
 */
export function toMetaMediaUrl(url: string, kind: "image" | "audio", channelType?: "MESSENGER" | "INSTAGRAM"): string {
  if (!/^https?:\/\/res\.cloudinary\.com\//i.test(url)) return url;
  if (kind === "image") return url.replace(/\.webp(?=$|[?#])/i, ".jpg");
  if (channelType === "INSTAGRAM") return url.replace(/\.mp3(?=$|[?#])/i, ".m4a");
  return url;
}

/** Send a raw image attachment in Messenger / Instagram. */
export async function sendMetaImageMessage(params: {
  channelType?: "MESSENGER" | "INSTAGRAM";
  accessToken: string;
  recipientId: string;
  imageUrl: string;
}): Promise<void> {
  await graphFetch(graphUrl("me/messages", params.accessToken), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      recipient: { id: params.recipientId },
      messaging_type: "RESPONSE",
      message: {
        attachment: {
          type: "image",
          // Instagram rejects Messenger-only payload fields such as is_reusable.
          payload: {
            url: toMetaMediaUrl(params.imageUrl, "image", params.channelType),
            ...(params.channelType === "INSTAGRAM" ? {} : { is_reusable: true }),
          },
        },
      },
    }),
  });
}

/** Send an audio/voice attachment in Messenger / Instagram. */
export async function sendMetaAudioMessage(params: {
  channelType?: "MESSENGER" | "INSTAGRAM";
  accessToken: string;
  recipientId: string;
  audioUrl: string;
}): Promise<void> {
  await graphFetch(graphUrl("me/messages", params.accessToken), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      recipient: { id: params.recipientId },
      messaging_type: "RESPONSE",
      message: {
        attachment: {
          type: "audio",
          payload: {
            url: toMetaMediaUrl(params.audioUrl, "audio", params.channelType),
            ...(params.channelType === "INSTAGRAM" ? {} : { is_reusable: true }),
          },
        },
      },
    }),
  });
}

/** Send a PDF / document file attachment in Messenger. */
export async function sendMetaFileMessage(params: {
  accessToken: string;
  recipientId: string;
  fileUrl: string;
}): Promise<void> {
  await graphFetch(graphUrl("me/messages", params.accessToken), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      recipient: { id: params.recipientId },
      messaging_type: "RESPONSE",
      message: {
        attachment: {
          type: "file",
          payload: { url: params.fileUrl, is_reusable: true },
        },
      },
    }),
  });
}

/**
 * Send a Generic Template product carousel: the main button ("এটি নিতে চাই" / "বুক করতে চাই", or the
 * merchant's own text; hidden when they turned it off) and "বিস্তারিত".
 * Works in Messenger and Instagram DMs; Instagram does not accept `image_aspect_ratio`.
 */
export async function sendMetaProductCarousel(params: {
  channelType?: "MESSENGER" | "INSTAGRAM";
  accessToken: string;
  recipientId: string;
  products: MetaProductCard[];
  quickReplies?: string[];
}): Promise<void> {
  const elements = params.products.slice(0, 10).map((p) => {
    const isService = p.kind === "SERVICE";
    const mainLabel = storedCardLabel(p.kind, p.actionLabel);
    const subtitle = isService
      ? `${p.priceText}${p.duration ? ` · ${p.duration}` : ""}`.slice(0, 80)
      : `${p.priceText}${p.stock <= 0 ? " · স্টক শেষ" : ""}`.slice(0, 80);

    return {
      title: p.title.slice(0, 80),
      subtitle,
      ...(p.imageUrl && /^https?:\/\//i.test(p.imageUrl) ? { image_url: toMetaMediaUrl(p.imageUrl, "image") } : {}),
      buttons: [
        ...(mainLabel
          ? [{ type: "postback", title: mainLabel, payload: `${isService ? "BOOK_SERVICE" : "ORDER_PRODUCT"}:${p.id}` }]
          : []),
        {
          type: "postback",
          title: "বিস্তারিত",
          payload: `${isService ? "DETAILS_SERVICE" : "DETAILS_PRODUCT"}:${p.id}`,
        },
        // Third (last allowed) button: the product's own page on the merchant's website, if set.
        ...(p.productUrl && /^https:\/\/\S+$/i.test(p.productUrl)
          ? [{ type: "web_url", title: "ওয়েবসাইটে দেখুন", url: p.productUrl.slice(0, 1000) }]
          : []),
      ],
    };
  });
  if (elements.length === 0) return;

  // Instagram only takes quick replies on text messages, not on templates.
  const quickReplies = params.quickReplies?.length && params.channelType !== "INSTAGRAM"
    ? params.quickReplies
        .map((q) => q.trim().slice(0, 20))
        .filter(Boolean)
        .slice(0, 11)
        .map((title) => ({ content_type: "text", title, payload: title }))
    : undefined;

  try {
    await graphFetch(graphUrl("me/messages", params.accessToken), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipient: { id: params.recipientId },
        messaging_type: "RESPONSE",
        message: {
          attachment: {
            type: "template",
            payload: {
              template_type: "generic",
              ...(params.channelType === "INSTAGRAM" ? {} : { image_aspect_ratio: "square" }),
              elements,
            },
          },
          ...(quickReplies?.length ? { quick_replies: quickReplies } : {}),
        },
      }),
    });
  } catch (err) {
    console.warn("[meta] Carousel failed, retrying without images and website buttons:", err);
    const noImageElements = elements.map(({ image_url: _ignored, buttons, ...rest }) => ({
      ...rest,
      buttons: buttons.filter((b) => b.type === "postback"),
    }));
    await graphFetch(graphUrl("me/messages", params.accessToken), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipient: { id: params.recipientId },
        messaging_type: "RESPONSE",
        message: {
          attachment: {
            type: "template",
            payload: {
              template_type: "generic",
              elements: noImageElements,
            },
          },
          ...(quickReplies?.length ? { quick_replies: quickReplies } : {}),
        },
      }),
    });
  }
}

export async function sendMetaTextMessage(params: {
  channelType: "MESSENGER" | "INSTAGRAM";
  accessToken: string;
  recipientId: string;
  text: string;
  messagingType?: "RESPONSE" | "UPDATE";
  quickReplies?: string[];
}): Promise<{ messageId: string | null }> {
  const limit = params.channelType === "INSTAGRAM" ? 1000 : 2000;
  const chunks = chunkText(params.text, limit);
  const quickReplies =
    params.quickReplies?.length
      ? params.quickReplies
          .map((q) => q.trim().slice(0, 20))
          .filter(Boolean)
          .slice(0, 11)
          .map((title) => ({ content_type: "text", title, payload: title }))
      : undefined;

  let lastId: string | null = null;
  for (let i = 0; i < chunks.length; i++) {
    const isLast = i === chunks.length - 1;
    const result = await graphFetch<{ message_id?: string }>(graphUrl("me/messages", params.accessToken), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipient: { id: params.recipientId },
        messaging_type: params.messagingType ?? "RESPONSE",
        message: {
          text: chunks[i],
          ...(isLast && quickReplies?.length ? { quick_replies: quickReplies } : {}),
        },
      }),
    });
    lastId = result.message_id ?? lastId;
  }
  return { messageId: lastId };
}

/**
 * Reply publicly under a comment.
 * Facebook: POST /{comment-id}/comments · Instagram: POST /{ig-comment-id}/replies
 * (needs pages_manage_engagement / instagram_manage_comments).
 */
export async function replyToMetaComment(params: {
  channelType: "MESSENGER" | "INSTAGRAM";
  accessToken: string;
  commentId: string;
  text: string;
}): Promise<{ id: string | null }> {
  const edge = params.channelType === "INSTAGRAM" ? "replies" : "comments";
  const result = await graphFetch<{ id?: string }>(graphUrl(`${params.commentId}/${edge}`, params.accessToken), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: params.text.slice(0, params.channelType === "INSTAGRAM" ? 2200 : 8000) }),
  });
  return { id: result.id ?? null };
}

/**
 * Hide or unhide a comment so only the commenter (and their friends, on Facebook) still see it.
 * Facebook: POST /{comment-id}?is_hidden=true · Instagram: POST /{ig-comment-id}?hide=true
 */
export async function setMetaCommentHidden(params: {
  channelType: "MESSENGER" | "INSTAGRAM";
  accessToken: string;
  commentId: string;
  hidden: boolean;
}): Promise<void> {
  const key = params.channelType === "INSTAGRAM" ? "hide" : "is_hidden";
  await graphFetch<{ success?: boolean }>(graphUrl(params.commentId, params.accessToken, { [key]: String(params.hidden) }), {
    method: "POST",
  });
}

/** Like a comment as the Page. Facebook only: the Instagram API has no way to like comments. */
export async function likeMetaComment(params: { accessToken: string; commentId: string }): Promise<void> {
  await graphFetch<{ success?: boolean }>(graphUrl(`${params.commentId}/likes`, params.accessToken), { method: "POST" });
}

/**
 * Send a Private Reply: a Messenger / Instagram DM to the person who wrote a comment.
 * Meta allows exactly ONE private reply per comment, within 7 days of the comment, so the text is
 * sent as a single message (truncated to the platform limit). Returns the recipient's
 * PSID / IGSID, which is the id their later inbox messages arrive with.
 */
export async function sendMetaPrivateReply(params: {
  channelType: "MESSENGER" | "INSTAGRAM";
  accessToken: string;
  commentId: string;
  text: string;
}): Promise<{ recipientId: string | null; messageId: string | null; text: string }> {
  const limit = params.channelType === "INSTAGRAM" ? 1000 : 2000;
  const text = params.text.length > limit ? `${params.text.slice(0, limit - 1)}…` : params.text;
  const result = await graphFetch<{ recipient_id?: string; message_id?: string }>(graphUrl("me/messages", params.accessToken), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ recipient: { comment_id: params.commentId }, message: { text } }),
  });
  return { recipientId: result.recipient_id ?? null, messageId: result.message_id ?? null, text };
}

/** Best-effort lookup of the post's caption and photo so comment replies match the exact product in the post. */
export async function fetchMetaPostContext(params: {
  channelType: "MESSENGER" | "INSTAGRAM";
  accessToken: string;
  postId: string;
}): Promise<{ caption: string | null; imageUrl: string | null; permalink: string | null }> {
  try {
    if (params.channelType === "INSTAGRAM") {
      const data = await graphFetch<{ caption?: string; media_url?: string; thumbnail_url?: string; permalink?: string }>(
        graphUrl(params.postId, params.accessToken, { fields: "caption,media_url,thumbnail_url,permalink" }),
      );
      return {
        caption: data.caption?.trim() || null,
        imageUrl: data.media_url ?? data.thumbnail_url ?? null,
        permalink: data.permalink?.trim() || null,
      };
    }

    const data = await graphFetch<{
      message?: string;
      story?: string;
      full_picture?: string;
      permalink_url?: string;
      attachments?: { data?: Array<{ title?: string; description?: string; media?: { image?: { src?: string } } }> };
    }>(
      graphUrl(params.postId, params.accessToken, {
        fields: "message,story,full_picture,permalink_url,attachments{title,description,media{image{src}}}",
      }),
    );
    const att = data.attachments?.data?.[0];
    const caption = [data.message, att?.title, att?.description, data.story].find((v) => v && v.trim())?.trim() ?? null;
    const imageUrl = data.full_picture ?? att?.media?.image?.src ?? null;
    return { caption, imageUrl, permalink: data.permalink_url?.trim() || null };
  } catch {
    return { caption: null, imageUrl: null, permalink: null };
  }
}

export interface MetaChannelPost {
  id: string;
  platform: "FACEBOOK" | "INSTAGRAM";
  channelName: string;
  caption: string;
  imageUrl: string | null;
  permalink: string;
  createdAt: string;
}

/**
 * Fetches recent published posts from a connected Facebook Page (MESSENGER channel)
 * or Instagram Business Account (INSTAGRAM channel) for the product/service post picker.
 */
export async function fetchChannelPosts(params: {
  channelType: "MESSENGER" | "INSTAGRAM";
  channelName: string;
  pageId: string;
  accessToken: string;
  limit?: number;
}): Promise<MetaChannelPost[]> {
  const limit = String(Math.min(Math.max(params.limit ?? 25, 1), 50));
  try {
    if (params.channelType === "INSTAGRAM") {
      const data = await graphFetch<{
        data?: Array<{
          id?: string;
          caption?: string;
          media_url?: string;
          thumbnail_url?: string;
          permalink?: string;
          timestamp?: string;
        }>;
      }>(
        graphUrl(`${params.pageId}/media`, params.accessToken, {
          fields: "id,caption,media_url,thumbnail_url,permalink,timestamp",
          limit,
        }),
      );
      return (data.data ?? [])
        .filter((item): item is typeof item & { id: string; permalink: string } => Boolean(item.id && item.permalink))
        .map((item) => ({
          id: item.id,
          platform: "INSTAGRAM" as const,
          channelName: params.channelName,
          caption: item.caption?.trim() || "(Instagram post)",
          imageUrl: item.thumbnail_url ?? item.media_url ?? null,
          permalink: item.permalink.trim(),
          createdAt: item.timestamp ?? new Date().toISOString(),
        }));
    }

    const data = await graphFetch<{
      data?: Array<{
        id?: string;
        message?: string;
        story?: string;
        full_picture?: string;
        permalink_url?: string;
        created_time?: string;
      }>;
    }>(
      graphUrl(`${params.pageId}/published_posts`, params.accessToken, {
        fields: "id,message,story,full_picture,permalink_url,created_time",
        limit,
      }),
    );
    return (data.data ?? [])
      .filter((item): item is typeof item & { id: string; permalink_url: string } => Boolean(item.id && item.permalink_url))
      .map((item) => ({
        id: item.id,
        platform: "FACEBOOK" as const,
        channelName: params.channelName,
        caption: (item.message ?? item.story ?? "").trim() || "(Facebook post)",
        imageUrl: item.full_picture ?? null,
        permalink: item.permalink_url.trim(),
        createdAt: item.created_time ?? new Date().toISOString(),
      }));
  } catch (err) {
    console.warn("[meta] Failed to fetch channel posts:", params.channelType, params.pageId, err);
    return [];
  }
}

/**
 * Meta CDN profile_pic URLs (`platform-lookaside.fbsbx.com` with `ext=` or `fbcdn.net` with hex `oe=`)
 * expire after a few days. Returns true when missing or past expiry so callers know to re-fetch.
 */
export function isMetaCdnUrlExpired(url: string | null | undefined): boolean {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    const ext = parsed.searchParams.get("ext");
    if (ext && /^\d+$/.test(ext)) {
      return Number(ext) * 1000 < Date.now();
    }
    const oe = parsed.searchParams.get("oe");
    if (oe && /^[0-9a-f]+$/i.test(oe)) {
      return parseInt(oe, 16) * 1000 < Date.now();
    }
    return false;
  } catch {
    return true;
  }
}

/** Best-effort lookup of the customer's display name and profile photo. Never throws. */
export async function fetchMetaUserProfile(params: {
  channelType: "MESSENGER" | "INSTAGRAM";
  accessToken: string;
  userId: string;
  pageId?: string | null;
}): Promise<{ name: string | null; avatar: string | null }> {
  let name: string | null = null;
  let avatar: string | null = null;

  try {
    if (params.channelType === "INSTAGRAM") {
      const data = await graphFetch<{ name?: string; username?: string; profile_pic?: string }>(
        graphUrl(params.userId, params.accessToken, { fields: "name,username,profile_pic" }),
      );
      name = data.name ?? data.username ?? null;
      avatar = data.profile_pic ?? null;
      return { name, avatar };
    }

    const data = await graphFetch<{ first_name?: string; last_name?: string; name?: string; profile_pic?: string }>(
      graphUrl(params.userId, params.accessToken, { fields: "first_name,last_name,name,profile_pic" }),
    );
    name = [data.first_name, data.last_name].filter(Boolean).join(" ") || data.name || null;
    avatar = data.profile_pic ?? null;
  } catch {
    // Fall through to conversations participants fallback below if pageId is available
  }

  if (!avatar && params.channelType === "MESSENGER") {
    try {
      const pic = await graphFetch<{ data?: { url?: string } }>(
        graphUrl(`${params.userId}/picture`, params.accessToken, { redirect: "false", type: "normal" }),
      );
      if (pic.data?.url) avatar = pic.data.url;
    } catch {
      // Best-effort only
    }
  }

  if ((!name || !avatar) && params.channelType === "MESSENGER" && params.pageId) {
    try {
      const convs = await graphFetch<{
        data?: Array<{ participants?: { data?: Array<{ id?: string; name?: string; picture?: { data?: { url?: string } } }> } }>;
      }>(graphUrl(`${params.pageId}/conversations`, params.accessToken, { user_id: params.userId, fields: "participants{id,name,picture{url}}" }));
      const participant = convs.data?.[0]?.participants?.data?.find((p) => p.id === params.userId);
      if (!name && participant?.name) name = participant.name;
      if (!avatar && participant?.picture?.data?.url) avatar = participant.picture.data.url;
    } catch {
      try {
        const convs = await graphFetch<{
          data?: Array<{ participants?: { data?: Array<{ id?: string; name?: string }> } }>;
        }>(graphUrl(`${params.pageId}/conversations`, params.accessToken, { user_id: params.userId, fields: "participants" }));
        const participant = convs.data?.[0]?.participants?.data?.find((p) => p.id === params.userId);
        if (!name && participant?.name) name = participant.name;
      } catch {
        // Best-effort only
      }
    }
  }

  if (!avatar) {
    console.warn(`[meta] Could not fetch profile_pic for ${params.channelType} user ${params.userId}`);
  }

  return { name, avatar };
}

/** Best-effort lookup of the customer's display name. Never throws. */
export async function fetchMetaUserName(params: {
  channelType: "MESSENGER" | "INSTAGRAM";
  accessToken: string;
  userId: string;
  pageId?: string | null;
}): Promise<string | null> {
  const { name } = await fetchMetaUserProfile(params);
  return name;
}

/** Validate a Page access token without requiring `pages_read_engagement`. */
export async function verifyPageAccessToken(
  accessToken: string,
  pageId?: string | null,
  channelType?: "MESSENGER" | "INSTAGRAM" | "WEB",
): Promise<{ id: string; name?: string; subscribed?: boolean }> {
  if (channelType === "MESSENGER" && pageId) {
    try {
      const subs = await graphFetch<{ data?: Array<{ id?: string }> }>(graphUrl(`${pageId}/subscribed_apps`, accessToken));
      return { id: pageId, subscribed: (subs.data?.length ?? 0) > 0 };
    } catch {
      // Fall through to minimal /me?fields=id check
    }
  }
  return graphFetch<{ id: string }>(graphUrl("me", accessToken, { fields: "id" }));
}

// ---------------------------------------------------------------------------
// 1-Click Facebook & Instagram OAuth helpers
// ---------------------------------------------------------------------------

/** Build the Facebook OAuth consent URL for connecting Pages & Instagram accounts. */
export function createMetaAuthorizationUrl(state: string, configId?: string): string {
  const appId = env.metaAppId;
  if (!appId) throw new Error("META_APP_ID is not configured");

  const url = new URL(`https://www.facebook.com/${env.metaGraphVersion}/dialog/oauth`);
  url.searchParams.set("client_id", appId);
  url.searchParams.set("redirect_uri", env.metaRedirectUri);
  url.searchParams.set("state", state);
  if (configId) {
    url.searchParams.set("config_id", configId);
    url.searchParams.set("override_default_response_type", "true");
  } else {
    url.searchParams.set("scope", env.metaOAuthScopes);
  }
  url.searchParams.set("response_type", "code");
  return url.toString();
}

/** Exchange the OAuth `code` for a short-lived token, then exchange it for a 60-day long-lived token. */
export async function exchangeMetaCodeForLongLivedToken(code: string): Promise<string> {
  const appId = env.metaAppId;
  const appSecret = env.metaAppSecret;
  if (!appId || !appSecret) throw new Error("Meta OAuth is not configured");

  const shortUrl = new URL(`https://graph.facebook.com/${env.metaGraphVersion}/oauth/access_token`);
  shortUrl.searchParams.set("client_id", appId);
  shortUrl.searchParams.set("redirect_uri", env.metaRedirectUri);
  shortUrl.searchParams.set("client_secret", appSecret);
  shortUrl.searchParams.set("code", code);

  const shortRes = await graphFetch<{ access_token?: string }>(shortUrl.toString());
  if (!shortRes.access_token) throw new Error("Meta did not return an access token");

  const longUrl = new URL(`https://graph.facebook.com/${env.metaGraphVersion}/oauth/access_token`);
  longUrl.searchParams.set("grant_type", "fb_exchange_token");
  longUrl.searchParams.set("client_id", appId);
  longUrl.searchParams.set("client_secret", appSecret);
  longUrl.searchParams.set("fb_exchange_token", shortRes.access_token);

  const longRes = await graphFetch<{ access_token?: string }>(longUrl.toString());
  return longRes.access_token ?? shortRes.access_token;
}

export interface MetaManagedPage {
  id: string;
  name: string;
  accessToken: string;
  pictureUrl: string | null;
  instagram: {
    id: string;
    username: string | null;
    profilePictureUrl: string | null;
  } | null;
}

/** Fetch all Facebook Pages the user manages along with their Page Access Tokens and linked Instagram Business Accounts. */
export async function fetchMetaManagedPages(userAccessToken: string): Promise<MetaManagedPage[]> {
  const data = await graphFetch<{
    data?: Array<{
      id?: string;
      name?: string;
      access_token?: string;
      picture?: { data?: { url?: string } };
      instagram_business_account?: {
        id?: string;
        username?: string;
        profile_picture_url?: string;
      };
    }>;
  }>(
    graphUrl("me/accounts", userAccessToken, {
      fields: "id,name,access_token,picture,instagram_business_account{id,username,profile_picture_url}",
      limit: "100",
    }),
  );

  const pages: MetaManagedPage[] = [];
  for (const row of data.data ?? []) {
    if (!row.id || !row.name || !row.access_token) continue;
    pages.push({
      id: row.id,
      name: row.name,
      accessToken: row.access_token,
      pictureUrl: row.picture?.data?.url ?? null,
      instagram: row.instagram_business_account?.id
        ? {
            id: row.instagram_business_account.id,
            username: row.instagram_business_account.username ?? null,
            profilePictureUrl: row.instagram_business_account.profile_picture_url ?? null,
          }
        : null,
    });
  }
  return pages;
}

/** Automatically subscribe a Facebook Page to this app's webhook fields. */
export async function subscribePageToApp(pageId: string, pageAccessToken: string): Promise<boolean> {
  // message_echoes: replies the owner types in Facebook/Business Suite, which the AI learns tone from.
  for (const fields of ["messages,messaging_postbacks,message_echoes,feed", "messages,messaging_postbacks,feed", "messages,messaging_postbacks"]) {
    try {
      const res = await graphFetch<{ success?: boolean }>(
        graphUrl(`${pageId}/subscribed_apps`, pageAccessToken, {
          subscribed_fields: fields,
        }),
        { method: "POST" },
      );
      if (res.success) return true;
    } catch (error) {
      console.warn(`[meta-oauth] Failed to subscribe page ${pageId} to (${fields}):`, error);
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// 1-Click Instagram Login OAuth helpers (Instagram API with Instagram Login)
// ---------------------------------------------------------------------------

/** Build the Instagram OAuth consent URL for connecting an Instagram Business/Creator account directly. */
export function createInstagramAuthorizationUrl(state: string): string {
  const appId = env.instagramAppId;
  if (!appId) throw new Error("INSTAGRAM_APP_ID / META_APP_ID is not configured");

  const url = new URL("https://www.instagram.com/oauth/authorize");
  url.searchParams.set("enable_fb_login", "0");
  url.searchParams.set("force_authentication", "1");
  url.searchParams.set("client_id", appId);
  url.searchParams.set("redirect_uri", env.instagramRedirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", env.instagramOAuthScopes);
  url.searchParams.set("state", state);
  return url.toString();
}

export interface InstagramConnectedAccount {
  id: string;
  username: string | null;
  profilePictureUrl: string | null;
  accessToken: string;
}

/** Exchange an Instagram OAuth `code` for a 60-day long-lived token and fetch the account profile. */
export async function exchangeInstagramCodeForAccount(code: string): Promise<InstagramConnectedAccount> {
  const appId = env.instagramAppId;
  const appSecret = env.instagramAppSecret;
  if (!appId || !appSecret) throw new Error("Instagram OAuth is not configured");

  const body = new URLSearchParams({
    client_id: appId,
    client_secret: appSecret,
    grant_type: "authorization_code",
    redirect_uri: env.instagramRedirectUri,
    code,
  });

  const shortRes = await graphFetch<{ access_token?: string; user_id?: string | number }>(
    "https://api.instagram.com/oauth/access_token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    },
  );
  if (!shortRes.access_token) throw new Error("Instagram did not return an access token");

  let accessToken = shortRes.access_token;
  try {
    const longUrl = new URL("https://graph.instagram.com/access_token");
    longUrl.searchParams.set("grant_type", "ig_exchange_token");
    longUrl.searchParams.set("client_secret", appSecret);
    longUrl.searchParams.set("access_token", shortRes.access_token);
    const longRes = await graphFetch<{ access_token?: string }>(longUrl.toString());
    if (longRes.access_token) accessToken = longRes.access_token;
  } catch (err) {
    console.warn("[instagram-oauth] Long-lived token exchange failed, keeping short-lived token:", err);
  }

  const profile = await graphFetch<{ user_id?: string; id?: string; username?: string; profile_picture_url?: string }>(
    graphUrl("me", accessToken, { fields: "user_id,username,profile_picture_url" }),
  );

  const accountId = String(profile.user_id ?? profile.id ?? shortRes.user_id ?? "");
  if (!accountId) throw new Error("Instagram did not return an account ID");

  // Best-effort webhook subscription for Instagram messages & comments.
  try {
    await graphFetch<{ success?: boolean }>(
      graphUrl("me/subscribed_apps", accessToken, { subscribed_fields: "messages,comments" }),
      { method: "POST" },
    );
  } catch (err) {
    console.warn("[instagram-oauth] Failed to subscribe Instagram account to webhooks:", err);
  }

  return {
    id: accountId,
    username: profile.username ?? null,
    profilePictureUrl: profile.profile_picture_url ?? null,
    accessToken,
  };
}

/** Best-effort lookup for an Instagram Business Account's profile picture URL. */
export async function fetchInstagramProfilePicture(igAccountId: string, accessToken: string): Promise<string | null> {
  try {
    const path = accessToken.startsWith("IG") ? "me" : igAccountId;
    const res = await graphFetch<{ profile_picture_url?: string }>(
      graphUrl(path, accessToken, { fields: "profile_picture_url" }),
    );
    return res.profile_picture_url ?? null;
  } catch {
    return null;
  }
}
