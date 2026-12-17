import { NextResponse, after, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { handleInboundMessage } from "@/lib/chat-pipeline";
import { handleMetaComment } from "@/lib/comment-pipeline";
import {
  fetchMetaUserProfile,
  isMetaCdnUrlExpired,
  parseMetaComments,
  parseMetaEvents,
  parseMetaOwnerEchoes,
  sendMetaImageMessage,
  sendMetaProductCarousel,
  sendMetaSenderAction,
  sendMetaTextMessage,
  verifyMetaSignature,
  type NormalizedMetaComment,
  type NormalizedMetaEvent,
  type NormalizedMetaOwnerEcho,
} from "@/lib/meta";
import { forgetOwnerStyle } from "@/lib/owner-style";
import { isUniqueViolation } from "@/lib/prisma";
import { metaVerifyQuerySchema, metaWebhookPayloadSchema } from "@/lib/validations/meta";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Webhook verification handshake (Meta App Dashboard → Webhooks → "Verify and save"). */
export async function GET(req: NextRequest) {
  const parsed = metaVerifyQuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  const expected = env.metaVerifyToken;

  if (parsed.success && expected && parsed.data["hub.verify_token"] === expected) {
    return new NextResponse(parsed.data["hub.challenge"], { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

/** Incoming Messenger / Instagram events. */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();

  // Facebook Login (Messenger + Page-linked Instagram) webhooks are signed with META_APP_SECRET;
  // Instagram Login webhooks are signed with the Instagram app's own secret (INSTAGRAM_APP_SECRET).
  const appSecrets = [env.metaAppSecret, env.instagramAppSecret].filter((s): s is string => Boolean(s));
  if (appSecrets.length > 0) {
    const signature = req.headers.get("x-hub-signature-256");
    if (!appSecrets.some((secret) => verifyMetaSignature(rawBody, signature, secret))) {
      console.warn("[meta-webhook] Invalid X-Hub-Signature-256 — check META_APP_SECRET / INSTAGRAM_APP_SECRET.");
      return new NextResponse("Invalid signature", { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    // Without the secret anyone could POST forged messages/comments and spend merchants' credits.
    console.error("[meta-webhook] META_APP_SECRET is not set — rejecting unsigned webhook in production.");
    return new NextResponse("Webhook signature verification is not configured", { status: 503 });
  } else {
    console.warn("[meta-webhook] META_APP_SECRET is not set – webhook signatures are NOT verified (dev only).");
  }

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return new NextResponse("Invalid JSON", { status: 400 });
  }
  const payload = metaWebhookPayloadSchema.safeParse(json);
  if (!payload.success) {
    console.warn("[meta-webhook] Payload failed validation:", payload.error.issues.slice(0, 3));
    return new NextResponse("Invalid payload", { status: 400 });
  }

  // One compact line per webhook (event kinds only, no customer text) to see what Meta actually sends,
  // e.g. whether Messenger button taps arrive as postbacks or under handover "standby".
  console.info(
    `[meta-webhook] ${payload.data.object}: ${(payload.data.entry ?? [])
      .map((e) => {
        const raw = e as { messaging?: Array<Record<string, unknown>>; standby?: unknown[]; changes?: Array<{ field: string }> };
        const kinds = (raw.messaging ?? []).map((ev) =>
          Object.keys(ev).filter((k) => !["sender", "recipient", "timestamp"].includes(k)).join("+") +
          ((ev.message as { is_echo?: boolean } | undefined)?.is_echo ? "(echo)" : ""),
        );
        if (raw.standby?.length) kinds.push(`standby×${raw.standby.length}`);
        for (const c of raw.changes ?? []) kinds.push(`change:${c.field}`);
        return kinds.join(",") || "empty";
      })
      .join(" | ")}`,
  );

  const events = parseMetaEvents(payload.data);
  const comments = parseMetaComments(payload.data);
  const ownerEchoes = parseMetaOwnerEchoes(payload.data);
  for (const ev of events) {
    if (ev.postbackProductId) {
      console.info(`[meta-webhook] Postback received: ${ev.channelType} ${ev.accountId} -> ${ev.postbackProductId}`);
    }
  }

  // Meta expects a fast 200; AI generation runs after the response is sent.
  // Comments and messages are handled independently so a slow one never blocks the other.
  after(async () => {
    for (const [i, event] of events.entries()) {
      try {
        const hasNewer = events.slice(i + 1).some((e) => e.senderId === event.senderId && e.accountId === event.accountId && !onlyMedia(e));
        await processMetaEvent(event, hasNewer);
      } catch (error) {
        console.error("[meta-webhook] Failed to process event", event.messageId, error);
      }
    }
  });
  after(async () => {
    for (const comment of comments) {
      try {
        await processMetaComment(comment);
      } catch (error) {
        console.error("[meta-webhook] Failed to process comment", comment.commentId, error);
      }
    }
  });

  if (ownerEchoes.length > 0) {
    after(async () => {
      // Our own sends echo back too, sometimes before their row is saved: wait, then de-duplicate.
      await new Promise((resolve) => setTimeout(resolve, 5000));
      for (const echo of ownerEchoes) {
        try {
          await storeOwnerEcho(echo);
        } catch (error) {
          console.error("[meta-webhook] Failed to store owner reply", echo.messageId, error);
        }
      }
    });
  }

  return new NextResponse("EVENT_RECEIVED", { status: 200 });
}

/**
 * Files a reply the owner typed straight in Facebook / Business Suite / Instagram into the inbox as an
 * AGENT message, so the inbox shows it and the AI can learn the owner's tone from it.
 */
async function storeOwnerEcho(echo: NormalizedMetaOwnerEcho): Promise<void> {
  if (echo.appId && echo.appId === env.metaAppId) return; // sent by this app (AI or dashboard reply)

  const channel = await prisma.channel.findFirst({
    where: { type: echo.channelType, externalId: echo.accountId, isActive: true },
    select: { id: true, workspaceId: true },
  });
  if (!channel) return;
  const conversation = await prisma.conversation.findUnique({
    where: { channelId_externalUserId: { channelId: channel.id, externalUserId: echo.customerId } },
    select: { id: true },
  });
  if (!conversation) return; // only learn from chats the customer started

  const already = await prisma.message.findUnique({ where: { externalId: echo.messageId }, select: { id: true } });
  if (already) return;
  // Instagram echoes carry no app id, and long AI replies go out in several chunks with one stored id,
  // so also drop any echo whose text is part of a reply this app sent in the last few minutes.
  const recentSent = await prisma.message.findMany({
    where: {
      conversationId: conversation.id,
      role: { in: ["AI", "AGENT"] },
      createdAt: { gte: new Date(Date.now() - 10 * 60 * 1000) },
    },
    select: { content: true },
  });
  const normalized = echo.text.replace(/\s+/g, " ").trim();
  if (recentSent.some((m) => m.content.replace(/\s+/g, " ").includes(normalized))) return;

  try {
    const message = await prisma.message.create({
      data: {
        workspaceId: channel.workspaceId,
        conversationId: conversation.id,
        role: "AGENT",
        content: echo.text,
        externalId: echo.messageId,
        deliveryStatus: "SENT",
        metadata: { source: "PLATFORM_APP" },
      },
    });
    await prisma.conversation.update({ where: { id: conversation.id }, data: { lastMessageAt: message.createdAt } });
    forgetOwnerStyle(channel.workspaceId);
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
  }
}

async function processMetaComment(comment: NormalizedMetaComment): Promise<void> {
  const channel = await prisma.channel.findFirst({
    where: { type: comment.channelType, externalId: comment.accountId, isActive: true },
  });
  if (!channel) {
    console.warn(`[meta-webhook] No active ${comment.channelType} channel for account ${comment.accountId}`);
    return;
  }
  await handleMetaComment(channel, comment);
}

/** Only a photo or voice note: the AI may be set not to read those, so it can't stand in for an earlier question. */
function onlyMedia(e: NormalizedMetaEvent): boolean {
  return Boolean(e.imageUrls?.length || e.audioUrls?.length) && !e.text.replace(/\[Customer sent [^\]]*\]/g, "").trim();
}

async function processMetaEvent(event: NormalizedMetaEvent, hasNewerInBatch = false): Promise<void> {
  const channel = await prisma.channel.findFirst({
    where: { type: event.channelType, externalId: event.accountId, isActive: true },
  });
  if (!channel) {
    console.warn(`[meta-webhook] No active ${event.channelType} channel for account ${event.accountId}`);
    return;
  }
  const accessToken = channel.accessToken;
  if (accessToken) {
    // Mark the message as seen and show Messenger "..." typing indicator immediately
    void sendMetaSenderAction({
      channelType: event.channelType,
      accessToken,
      recipientId: event.senderId,
      action: "mark_seen",
    }).then(() =>
      sendMetaSenderAction({
        channelType: event.channelType,
        accessToken,
        recipientId: event.senderId,
        action: "typing_on",
      }),
    );
  }

  const existing = await prisma.conversation.findUnique({
    where: { channelId_externalUserId: { channelId: channel.id, externalUserId: event.senderId } },
    select: { customerName: true, customerAvatar: true },
  });
  const profile =
    (!existing?.customerName || isMetaCdnUrlExpired(existing?.customerAvatar)) && accessToken
      ? await fetchMetaUserProfile({
          channelType: event.channelType,
          accessToken,
          userId: event.senderId,
          pageId: channel.externalId,
        })
      : null;

  const result = await handleInboundMessage({
    workspaceId: channel.workspaceId,
    channelId: channel.id,
    channelType: channel.type,
    externalUserId: event.senderId,
    externalMessageId: event.messageId,
    text: event.text,
    imageUrls: event.imageUrls,
    stickerUrls: event.stickerUrls,
    audioUrls: event.audioUrls,
    postbackProductId: event.postbackProductId,
    hasNewerInBatch,
    customerName: profile?.name ?? null,
    customerAvatar: profile?.avatar ?? null,
    deliver: async (text, extras) => {
      if (!accessToken) throw new Error("Channel has no Page access token configured");
      // Messenger and Instagram DMs both render Generic Template cards.
      const hasCards = Boolean(extras?.productCards?.length);
      const hasImages =
        (event.channelType === "MESSENGER" || event.channelType === "INSTAGRAM") &&
        Boolean(extras?.imageUrls?.length);
      const hasFollowUp = Boolean(extras?.followUpText);
      const sent = await sendMetaTextMessage({
        channelType: event.channelType,
        accessToken,
        recipientId: event.senderId,
        text,
        quickReplies: !hasCards && !hasImages && !hasFollowUp ? extras?.quickReplies : undefined,
      });
      if (hasImages && extras?.imageUrls) {
        for (const imageUrl of extras.imageUrls) {
          await sendMetaImageMessage({
            channelType: event.channelType,
            accessToken,
            recipientId: event.senderId,
            imageUrl,
          }).catch((err) => console.error("[meta-webhook] Product image send failed:", err));
        }
      }
      if (hasCards && extras?.productCards) {
        await sendMetaProductCarousel({
          channelType: event.channelType,
          accessToken,
          recipientId: event.senderId,
          products: extras.productCards,
          quickReplies: hasFollowUp ? undefined : extras.quickReplies,
        }).catch((err) => console.error("[meta-webhook] Product carousel send failed:", err));
      }
      if (hasFollowUp && extras?.followUpText) {
        await sendMetaTextMessage({
          channelType: event.channelType,
          accessToken,
          recipientId: event.senderId,
          text: extras.followUpText,
          quickReplies: extras.quickReplies,
        }).catch((err) => console.error("[meta-webhook] Follow-up send failed:", err));
      }
      return { externalId: sent.messageId };
    },
  });

  if (result.status === "ERROR") {
    console.error(`[meta-webhook] AI reply error (${channel.type}):`, result.error);
  }
}
