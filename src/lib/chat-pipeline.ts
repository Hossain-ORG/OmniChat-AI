import { isWorkspaceLive } from "@/lib/account-lifecycle";
import { cardActionLabel } from "@/lib/card-buttons";
import type { ChannelType, Prisma } from "@prisma/client";
import { prisma, isUniqueViolation } from "@/lib/prisma";
import { runAiEngine, transcribeAudioUrls } from "@/lib/ai-engine";
import type { MetaProductCard } from "@/lib/meta";
import { calculateReplyCreditCost, commitCredit, dailyLimitReached, refundCredit, reserveCredit } from "@/lib/credits";
import { inTimeWindow } from "@/lib/schedule";
import { sendHumanAttentionNotifications } from "@/lib/notifications";

export type InboundStatus =
  | "REPLIED" // AI replied (credits spent)
  | "PAUSED_HUMAN" // human takeover active – no AI reply
  | "AI_DISABLED" // merchant switched AI off for the workspace
  | "SUSPENDED" // workspace suspended by a platform admin
  | "NO_CREDITS" // credit balance is 0 – no AI reply
  | "DAILY_LIMIT" // the owner's daily credit limit is used up – no AI reply until midnight
  | "OFF_HOURS" // outside business hours – no AI reply (the closed-hours message may go out, free)
  | "SUPERSEDED" // the customer wrote again right after: the newest message gets the one reply
  | "DUPLICATE" // webhook retry for a message we already stored
  | "ERROR"; // AI generation or delivery failed (credit refunded)

export interface InboundMessageInput {
  workspaceId: string;
  channelId: string;
  channelType: ChannelType;
  externalUserId: string;
  text: string;
  imageUrls?: string[];
  stickerUrls?: string[];
  audioUrls?: string[];
  postbackProductId?: string;
  pageUrl?: string;
  pageTitle?: string;
  pageProductId?: string;
  externalMessageId?: string | null;
  customerName?: string | null;
  customerAvatar?: string | null;
  creditNote?: string;
  /** The same webhook carries a newer message of this customer: store this one, that one gets the reply. */
  hasNewerInBatch?: boolean;
  isSandbox?: boolean;
  /**
   * Delivers the AI reply to the customer (e.g. Meta Send API). Omit for channels where the
   * reply is returned in the HTTP response (website widget). Throwing marks delivery as failed.
   */
  deliver?: (
    text: string,
    extras?: { followUpText?: string | null; productCards: MetaProductCard[]; imageUrls: string[]; quickReplies: string[] },
  ) => Promise<{ externalId?: string | null } | void>;
}

export interface InboundResult {
  status: InboundStatus;
  conversationId: string | null;
  customerMessage?: { id: string; content: string; createdAt: Date };
  reply?: {
    id: string;
    content: string;
    createdAt: Date;
    productCards: MetaProductCard[];
    imageUrls: string[];
    quickReplies: string[];
  };
  humanTakeover: boolean;
  createdOrderIds: string[];
  error?: string;
}

/** The closed-hours message goes to the same chat at most this often. */
const OFF_HOURS_REPEAT_MS = 12 * 60 * 60 * 1000;

/** Sends the owner's closed-hours message (no credits) unless this chat got it recently. */
async function sendOffHoursMessage(
  input: InboundMessageInput,
  conversationId: string,
  message: string | null,
): Promise<InboundResult["reply"] | null> {
  const text = message?.trim();
  if (!text) return null;
  const recent = await prisma.message.findFirst({
    where: {
      conversationId,
      role: "AI",
      createdAt: { gt: new Date(Date.now() - OFF_HOURS_REPEAT_MS) },
      metadata: { path: ["offHours"], equals: true },
    },
    select: { id: true },
  });
  if (recent) return null;
  let externalId: string | null = null;
  try {
    if (input.deliver) {
      const delivered = await input.deliver(text, { followUpText: null, productCards: [], imageUrls: [], quickReplies: [] });
      externalId = delivered?.externalId ?? null;
    }
  } catch (err) {
    console.error("[chat] closed-hours message failed to send:", err);
    return null;
  }
  const saved = await prisma.message.create({
    data: {
      workspaceId: input.workspaceId,
      conversationId,
      role: "AI",
      content: text,
      externalId,
      deliveryStatus: "SENT",
      metadata: { offHours: true } as Prisma.InputJsonValue,
    },
  });
  await prisma.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: saved.createdAt } });
  return { id: saved.id, content: saved.content, createdAt: saved.createdAt, productCards: [], imageUrls: [], quickReplies: [] };
}

/** People split one question over several messages ("👍", then "dam koto?"): wait this long for the rest. */
const BURST_WAIT_MS = 3_000;

/** Did the customer send another message after this one, that the AI will answer? */
async function hasNewerMessage(
  message: { id: string; conversationId: string; createdAt: Date },
  reads: { aiReadImages: boolean; aiReadVoice: boolean },
): Promise<boolean> {
  const newer = await prisma.message.findMany({
    where: { conversationId: message.conversationId, role: "CUSTOMER", createdAt: { gt: message.createdAt }, id: { not: message.id } },
    select: { content: true, metadata: true },
    take: 10,
  });
  return newer.some((m) => {
    if (m.content.replace(/\[Customer sent [^\]]*\]/g, "").trim()) return true;
    // Only a photo / voice note the AI may not read: it gets no reply, so it can't stand in for this one.
    const media = m.metadata as { imageUrls?: unknown[]; audioUrls?: unknown[] } | null;
    return !((media?.imageUrls?.length && !reads.aiReadImages) || (media?.audioUrls?.length && !reads.aiReadVoice));
  });
}

/**
 * Unified inbound pipeline shared by all channels:
 * persist customer message → check AI enabled / human takeover / credits →
 * run AI engine (with tool calling) → deliver → persist reply → charge credits.
 */
export async function handleInboundMessage(input: InboundMessageInput): Promise<InboundResult> {
  // Voice notes are transcribed later, and only when the AI is actually going to reply, so we never
  // pay for Whisper on messages that end up paused, AI-off, suspended or out of credits.
  let text = input.text.trim().slice(0, 4000);

  const conversation = await prisma.conversation.upsert({
    where: { channelId_externalUserId: { channelId: input.channelId, externalUserId: input.externalUserId } },
    create: {
      workspaceId: input.workspaceId,
      channelId: input.channelId,
      externalUserId: input.externalUserId,
      customerName: input.customerName ?? null,
      customerAvatar: input.customerAvatar ?? null,
    },
    update: {
      ...(input.customerName ? { customerName: input.customerName } : {}),
      ...(input.customerAvatar ? { customerAvatar: input.customerAvatar } : {}),
    },
  });

  let customerMessage;
  try {
    customerMessage = await prisma.message.create({
      data: {
        workspaceId: input.workspaceId,
        conversationId: conversation.id,
        role: "CUSTOMER",
        content: text,
        externalId: input.externalMessageId ?? null,
        ...(input.imageUrls?.length || input.stickerUrls?.length || input.audioUrls?.length || input.postbackProductId
          ? {
              metadata: {
                ...(input.imageUrls?.length ? { imageUrls: input.imageUrls } : {}),
                ...(input.stickerUrls?.length ? { stickerUrls: input.stickerUrls } : {}),
                ...(input.audioUrls?.length ? { audioUrls: input.audioUrls } : {}),
                // Which card was tapped, so later questions ("dam koto?") are still about that item.
                ...(input.postbackProductId ? { postbackProductId: input.postbackProductId } : {}),
              } as unknown as Prisma.InputJsonValue,
            }
          : {}),
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { status: "DUPLICATE", conversationId: conversation.id, humanTakeover: conversation.humanTakeover, createdOrderIds: [] };
    }
    throw error;
  }

  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      lastMessageAt: customerMessage.createdAt,
      ...(input.isSandbox ? { unreadCount: 0 } : { unreadCount: { increment: 1 } }),
    },
  });

  const base = {
    conversationId: conversation.id,
    customerMessage: { id: customerMessage.id, content: customerMessage.content, createdAt: customerMessage.createdAt },
    createdOrderIds: [] as string[],
  };

  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: input.workspaceId },
    select: {
      aiEnabled: true,
      status: true,
      aiReadImages: true,
      aiReadVoice: true,
      deletionRequestedAt: true,
      deletedAt: true,
      productCardButton: true,
      productCardButtonText: true,
      serviceCardButton: true,
      serviceCardButtonText: true,
      aiHoursEnabled: true,
      aiHoursStart: true,
      aiHoursEnd: true,
      offHoursMessage: true,
    },
  });
  const isTemporarilyPaused = Boolean(conversation.aiPausedUntil && conversation.aiPausedUntil > new Date());
  // Suspended, or the owner deleted the account: the bot stays quiet.
  if (!isWorkspaceLive(workspace)) return { ...base, status: "SUSPENDED", humanTakeover: conversation.humanTakeover || isTemporarilyPaused };
  if (!workspace.aiEnabled) return { ...base, status: "AI_DISABLED", humanTakeover: conversation.humanTakeover || isTemporarilyPaused };
  if (conversation.humanTakeover || isTemporarilyPaused) {
    if (!input.isSandbox) {
      await sendHumanAttentionNotifications({
        workspaceId: input.workspaceId,
        conversationId: conversation.id,
        customerName: conversation.customerName ?? input.customerName ?? `Visitor ${input.externalUserId.slice(-5)}`,
        preview: text,
        eventKey: `${conversation.id}:${customerMessage.id}`,
        isHandoff: false,
      });
    }
    return { ...base, status: "PAUSED_HUMAN", humanTakeover: true };
  }

  // Business hours: outside them the AI stays quiet; the team is told, and the customer may get the
  // owner's closed-hours message (free, at most once per chat every OFF_HOURS_REPEAT_MS).
  if (workspace.aiHoursEnabled && !inTimeWindow(workspace.aiHoursStart, workspace.aiHoursEnd)) {
    const reply = await sendOffHoursMessage(input, conversation.id, workspace.offHoursMessage);
    if (!input.isSandbox) {
      await sendHumanAttentionNotifications({
        workspaceId: input.workspaceId,
        conversationId: conversation.id,
        customerName: conversation.customerName ?? input.customerName ?? `Visitor ${input.externalUserId.slice(-5)}`,
        preview: text,
        eventKey: `${conversation.id}:${customerMessage.id}`,
        isHandoff: false,
      });
    }
    return { ...base, status: "OFF_HOURS", humanTakeover: false, ...(reply ? { reply } : {}) };
  }

  // Cost controls: the merchant can stop the AI reading photos / voice notes (the dearer replies).
  // The text part is still answered; a message that is only a photo or voice note waits for the team.
  const imageUrls = workspace.aiReadImages ? input.imageUrls : undefined;
  const audioUrls = workspace.aiReadVoice ? input.audioUrls : undefined;
  const mediaSkipped = (input.imageUrls?.length && !imageUrls) || (input.audioUrls?.length && !audioUrls);
  if (mediaSkipped && !text.replace(/\[Customer sent [^\]]*\]/g, "").trim()) {
    await prisma.message.create({
      data: {
        workspaceId: input.workspaceId,
        conversationId: conversation.id,
        role: "SYSTEM",
        content: "AI auto-reply skipped: reading photos / voice messages is turned off in Settings. Please reply manually.",
      },
    });
    if (!input.isSandbox) {
      await sendHumanAttentionNotifications({
        workspaceId: input.workspaceId,
        conversationId: conversation.id,
        customerName: conversation.customerName ?? input.customerName ?? `Visitor ${input.externalUserId.slice(-5)}`,
        preview: text,
        eventKey: `${conversation.id}:${customerMessage.id}`,
        isHandoff: true,
      });
    }
    return { ...base, status: "PAUSED_HUMAN", humanTakeover: false };
  }

  // One reply per burst on Messenger / Instagram. A card tap and a voice note always get their own:
  // the tap says which item it is about, and the voice note is only transcribed here.
  const canYield = Boolean(input.deliver) && !input.postbackProductId && !audioUrls?.length;
  if (canYield) {
    if (!input.hasNewerInBatch) await new Promise((resolve) => setTimeout(resolve, BURST_WAIT_MS));
    if (input.hasNewerInBatch || (await hasNewerMessage(customerMessage, workspace))) {
      return { ...base, status: "SUPERSEDED", humanTakeover: false };
    }
  }

  const hasImage = Boolean(imageUrls?.length);
  let hasVoice = false;
  if (audioUrls?.length) {
    // Cheap pre-check so we do not transcribe for a workspace that cannot pay for the reply.
    const balance = await prisma.workspace.findUnique({
      where: { id: input.workspaceId },
      select: { freeCredits: true, paidCredits: true },
    });
    const fullCost = calculateReplyCreditCost({ hasImage, hasVoice: true });
    if (balance && balance.freeCredits + balance.paidCredits >= fullCost) {
      const transcripts = await transcribeAudioUrls(audioUrls);
      if (transcripts.length > 0) {
        // The voice surcharge is only charged when the voice note was actually understood.
        hasVoice = true;
        const voiceBlock = transcripts.map((t) => `[ভয়েস মেসেজ]: "${t}"`).join("\n");
        const withoutPlaceholder = text.replace(/\[Customer sent a voice message\]/g, "").trim();
        text = [withoutPlaceholder, voiceBlock].filter(Boolean).join("\n").slice(0, 4000);
        await prisma.message.update({ where: { id: customerMessage.id }, data: { content: text } });
        base.customerMessage = { ...base.customerMessage, content: text };
      }
    }
  }
  const creditCost = calculateReplyCreditCost({ hasImage, hasVoice });
  const bucket = await reserveCredit(input.workspaceId, creditCost);
  if (!bucket && (await dailyLimitReached(input.workspaceId, creditCost))) {
    await prisma.message.create({
      data: {
        workspaceId: input.workspaceId,
        conversationId: conversation.id,
        role: "SYSTEM",
        content: "AI auto-reply skipped: today's credit limit (Settings) is used up. The AI starts again at midnight.",
      },
    });
    if (!input.isSandbox) {
      await sendHumanAttentionNotifications({
        workspaceId: input.workspaceId,
        conversationId: conversation.id,
        customerName: conversation.customerName ?? input.customerName ?? `Visitor ${input.externalUserId.slice(-5)}`,
        preview: text,
        eventKey: `${conversation.id}:${customerMessage.id}`,
        isHandoff: false,
      });
    }
    return { ...base, status: "DAILY_LIMIT", humanTakeover: false };
  }
  if (!bucket) {
    await prisma.message.create({
      data: {
        workspaceId: input.workspaceId,
        conversationId: conversation.id,
        role: "SYSTEM",
        content: "AI auto-reply skipped: message credits are exhausted. Top up credits to resume.",
      },
    });
    return { ...base, status: "NO_CREDITS", humanTakeover: false };
  }

  try {
    const result = await runAiEngine({
      workspaceId: input.workspaceId,
      conversationId: conversation.id,
      imageUrls,
      postbackProductId: input.postbackProductId,
      pageUrl: input.pageUrl,
      pageTitle: input.pageTitle,
      pageProductId: input.pageProductId,
      creditCost,
    });

    // The customer wrote again while the AI was thinking: that message's reply covers this one too.
    // Not when the AI already did something (order, handoff): its reply must go out.
    if (canYield && !result.acted && (await hasNewerMessage(customerMessage, workspace))) {
      await refundCredit(input.workspaceId, bucket);
      return { ...base, status: "SUPERSEDED", humanTakeover: false };
    }

    // Card main button per Settings (text or hidden); stored with the message so history shows the same.
    for (const card of result.productCards) card.actionLabel = cardActionLabel(card.kind, workspace);

    let externalId: string | null = null;
    if (input.deliver) {
      const delivered = await input.deliver(result.reply, {
        followUpText: result.followUpText,
        productCards: result.productCards,
        imageUrls: result.imageUrls,
        quickReplies: result.quickReplies,
      });
      externalId = delivered?.externalId ?? null;
    }

    const metadata = {
      ...(result.productCards.length > 0 ? { productCards: result.productCards } : {}),
      ...(result.imageUrls.length > 0 ? { imageUrls: result.imageUrls } : {}),
      ...(result.quickReplies.length > 0 ? { quickReplies: result.quickReplies } : {}),
      // Real LLM cost of this reply (tokens across all tool rounds) vs. the credits charged.
      ...(result.usage ? { usage: { ...result.usage, model: result.model, credits: creditCost } } : {}),
    } as unknown as Prisma.InputJsonValue;

    const reply = await prisma.message.create({
      data: {
        workspaceId: input.workspaceId,
        conversationId: conversation.id,
        role: "AI",
        // Inbox and the AI's own history should show the follow-up question that went out separately.
        content: result.followUpText ? `${result.reply}\n\n${result.followUpText}` : result.reply,
        externalId,
        deliveryStatus: "SENT",
        metadata,
      },
    });
    await prisma.conversation.update({ where: { id: conversation.id }, data: { lastMessageAt: reply.createdAt } });
    const defaultCreditNote = hasVoice && hasImage
      ? "AI voice + image reply"
      : hasVoice
        ? "AI voice reply"
        : hasImage
          ? "AI image reply"
          : "AI reply";
    await commitCredit(input.workspaceId, bucket, reply.id, input.creditNote ?? defaultCreditNote);

    if (result.handoffRequested && !input.isSandbox) {
      await sendHumanAttentionNotifications({
        workspaceId: input.workspaceId,
        conversationId: conversation.id,
        customerName: conversation.customerName ?? input.customerName ?? `Visitor ${input.externalUserId.slice(-5)}`,
        preview: text,
        eventKey: `${conversation.id}:${reply.id}`,
        isHandoff: true,
      });
    }

    return {
      ...base,
      status: "REPLIED",
      reply: {
        id: reply.id,
        content: reply.content,
        createdAt: reply.createdAt,
        productCards: result.productCards,
        imageUrls: result.imageUrls,
        quickReplies: result.quickReplies,
      },
      humanTakeover: result.handoffRequested,
      createdOrderIds: result.createdOrderIds,
    };
  } catch (error) {
    await refundCredit(input.workspaceId, bucket);
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[chat-pipeline] AI reply failed for conversation ${conversation.id}:`, error);
    await prisma.message.create({
      data: {
        workspaceId: input.workspaceId,
        conversationId: conversation.id,
        role: "SYSTEM",
        content: `AI reply failed (credit refunded): ${message.slice(0, 300)}`,
      },
    });
    // The customer is left without an answer: tell the team instead of failing silently.
    if (!input.isSandbox) {
      await sendHumanAttentionNotifications({
        workspaceId: input.workspaceId,
        conversationId: conversation.id,
        customerName: conversation.customerName ?? input.customerName ?? `Visitor ${input.externalUserId.slice(-5)}`,
        preview: `AI উত্তর দিতে পারেনি: ${text}`,
        eventKey: `${conversation.id}:${customerMessage.id}:failed`,
        isHandoff: false,
      }).catch((err) => console.error("[chat-pipeline] failure notification failed:", err));
    }
    return { ...base, status: "ERROR", humanTakeover: conversation.humanTakeover, error: message };
  }
}

const ONE_HOUR_MS = 60 * 60 * 1000;

/**
 * Toggle 1-hour AI pause when a Page admin sends a single "." message from Meta Business Suite.
 * If AI is already paused (either via humanTakeover or active aiPausedUntil), resumes immediately.
 */
export async function toggleDotPause(params: {
  workspaceId: string;
  channelId: string;
  externalUserId: string;
}): Promise<"PAUSED" | "RESUMED" | "NOT_FOUND"> {
  const conversation = await prisma.conversation.findUnique({
    where: { channelId_externalUserId: { channelId: params.channelId, externalUserId: params.externalUserId } },
  });
  if (!conversation || conversation.workspaceId !== params.workspaceId) return "NOT_FOUND";

  const now = new Date();
  const currentlyPaused = conversation.humanTakeover || Boolean(conversation.aiPausedUntil && conversation.aiPausedUntil > now);

  if (currentlyPaused) {
    await prisma.$transaction([
      prisma.conversation.update({
        where: { id: conversation.id },
        data: { humanTakeover: false, aiPausedUntil: null, takeoverReason: null },
      }),
      prisma.message.create({
        data: {
          workspaceId: params.workspaceId,
          conversationId: conversation.id,
          role: "SYSTEM",
          content: "Admin sent '.' — AI auto-reply resumed immediately.",
        },
      }),
    ]);
    return "RESUMED";
  }

  const until = new Date(now.getTime() + ONE_HOUR_MS);
  await prisma.$transaction([
    prisma.conversation.update({
      where: { id: conversation.id },
      data: { aiPausedUntil: until, takeoverReason: "Paused for 1 hour via '.' command" },
    }),
    prisma.message.create({
      data: {
        workspaceId: params.workspaceId,
        conversationId: conversation.id,
        role: "SYSTEM",
        content: "Admin sent '.' — AI paused for 1 hour.",
      },
    }),
  ]);
  return "PAUSED";
}
