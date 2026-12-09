import { createHmac, timingSafeEqual } from "node:crypto";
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
type MetaAttachment = { type: string };

export interface NormalizedMetaEvent {
  channelType: Extract<ChannelType, "MESSENGER" | "INSTAGRAM">;
  /** Page id (Messenger) or Instagram account id (Instagram) that received the message */
  accountId: string;
  senderId: string;
  messageId: string;
  text: string;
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
        const text = [event.message.text?.trim(), describeAttachments(event.message.attachments)]
          .filter(Boolean)
          .join(" ")
          .trim();
        if (!text) continue;
        events.push({ channelType, accountId, senderId, messageId: event.message.mid, text });
      } else if (event.postback) {
        const text = (event.postback.title ?? event.postback.payload ?? "").trim();
        if (!text) continue;
        events.push({
          channelType,
          accountId,
          senderId,
          messageId: event.postback.mid ?? `postback_${senderId}_${event.timestamp}`,
          text,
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
        if (!parsed.success) continue; // likes, posts, reactions, ...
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
  const url = new URL(`https://graph.facebook.com/${env.metaGraphVersion}/${path.replace(/^\//, "")}`);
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
export async function sendMetaTextMessage(params: {
  channelType: "MESSENGER" | "INSTAGRAM";
  accessToken: string;
  recipientId: string;
  text: string;
  messagingType?: "RESPONSE" | "UPDATE";
}): Promise<{ messageId: string | null }> {
  const limit = params.channelType === "INSTAGRAM" ? 1000 : 2000;
  let lastId: string | null = null;
  for (const chunk of chunkText(params.text, limit)) {
    const result = await graphFetch<{ message_id?: string }>(graphUrl("me/messages", params.accessToken), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipient: { id: params.recipientId },
        messaging_type: params.messagingType ?? "RESPONSE",
        message: { text: chunk },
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

/** Best-effort lookup of the customer's display name. Never throws. */
export async function fetchMetaUserName(params: {
  channelType: "MESSENGER" | "INSTAGRAM";
  accessToken: string;
  userId: string;
}): Promise<string | null> {
  try {
    if (params.channelType === "INSTAGRAM") {
      const data = await graphFetch<{ name?: string; username?: string }>(
        graphUrl(params.userId, params.accessToken, { fields: "name,username" }),
      );
      return data.name ?? data.username ?? null;
    }
    const data = await graphFetch<{ first_name?: string; last_name?: string }>(
      graphUrl(params.userId, params.accessToken, { fields: "first_name,last_name" }),
    );
    const name = [data.first_name, data.last_name].filter(Boolean).join(" ");
    return name || null;
  } catch {
    return null;
  }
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

const META_OAUTH_SCOPES = [
  "pages_show_list",
  "pages_messaging",
  "pages_manage_metadata",
  "business_management",
].join(",");

/** Build the Facebook OAuth consent URL for connecting Pages & Instagram accounts. */
export function createMetaAuthorizationUrl(state: string): string {
  const appId = env.metaAppId;
  if (!appId) throw new Error("META_APP_ID is not configured");

  const url = new URL(`https://www.facebook.com/${env.metaGraphVersion}/dialog/oauth`);
  url.searchParams.set("client_id", appId);
  url.searchParams.set("redirect_uri", env.metaRedirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", META_OAUTH_SCOPES);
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
  try {
    const res = await graphFetch<{ success?: boolean }>(
      graphUrl(`${pageId}/subscribed_apps`, pageAccessToken, {
        subscribed_fields: "messages,messaging_postbacks,feed",
      }),
      { method: "POST" },
    );
    return Boolean(res.success);
  } catch (error) {
    console.warn(`[meta-oauth] Failed to subscribe page ${pageId} to webhook fields:`, error);
    return false;
  }
}
