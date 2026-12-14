"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireWorkspace } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { MetaApiError, sendMetaAudioMessage, sendMetaImageMessage, sendMetaTextMessage } from "@/lib/meta";
import { formatDateTime } from "@/lib/utils";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { agentReplySchema, takeoverSchema } from "@/lib/validations/inbox";

export async function setHumanTakeoverAction(input: unknown): Promise<ActionResult> {
  const [{ workspace, user }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const v = validate(takeoverSchema, input);
  if (!v.success) return v.result;
  const { conversationId, enabled } = v.data;

  const conversation = await prisma.conversation.findFirst({ where: { id: conversationId, workspaceId: workspace.id } });
  if (!conversation) return fail(bn ? "কনভারসেশন পাওয়া যায়নি" : "Conversation not found");
  const isPaused = conversation.humanTakeover || Boolean(conversation.aiPausedUntil && conversation.aiPausedUntil > new Date());
  if (isPaused !== enabled) {
    await prisma.$transaction([
      prisma.conversation.update({
        where: { id: conversation.id },
        data: {
          humanTakeover: enabled,
          aiPausedUntil: null,
          takeoverReason: enabled ? `Taken over by ${user.name}` : null,
        },
      }),
      prisma.message.create({
        data: {
          workspaceId: workspace.id,
          conversationId: conversation.id,
          role: "SYSTEM",
          content: enabled ? `${user.name} took over the conversation — AI paused.` : `${user.name} handed the conversation back to AI.`,
        },
      }),
    ]);
  }
  revalidatePath("/dashboard/inbox");
  return {
    ok: true,
    message: enabled
      ? bn
        ? "আপনি চ্যাটটি নিয়েছেন — AI থামানো হয়েছে"
        : "You're handling this chat — AI paused"
      : bn
        ? "AI অটো-রিপ্লাই আবার চালু হয়েছে"
        : "AI auto-reply resumed",
  };
}

export interface SentThreadMessage {
  id: string;
  role: "AGENT";
  content: string;
  metadata: unknown;
  createdAt: string;
  createdAtText: string;
}

/** Manual merchant reply. Sends via Meta for Messenger/Instagram; web visitors receive it via widget polling. */
export async function sendAgentReplyAction(input: unknown): Promise<ActionResult<SentThreadMessage>> {
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const v = validate(agentReplySchema, input);
  if (!v.success) return v.result;
  const { conversationId, text, imageUrls, audioUrls } = v.data;

  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, workspaceId: workspace.id },
    include: { channel: true },
  });
  if (!conversation) return fail(bn ? "কনভারসেশন পাওয়া যায়নি" : "Conversation not found");

  let externalId: string | null = null;
  const channelType = conversation.channel.type;
  if (channelType === "MESSENGER" || channelType === "INSTAGRAM") {
    if (!conversation.channel.accessToken) return fail(bn ? "এই চ্যানেলের Page access token নেই" : "This channel has no Page access token");
    try {
      if (text) {
        const sent = await sendMetaTextMessage({
          channelType,
          accessToken: conversation.channel.accessToken,
          recipientId: conversation.externalUserId,
          text,
        });
        externalId = sent.messageId;
      }
      for (const imageUrl of imageUrls) {
        await sendMetaImageMessage({
          channelType,
          accessToken: conversation.channel.accessToken,
          recipientId: conversation.externalUserId,
          imageUrl,
        });
      }
      for (const audioUrl of audioUrls) {
        await sendMetaAudioMessage({
          channelType,
          accessToken: conversation.channel.accessToken,
          recipientId: conversation.externalUserId,
          audioUrl,
        });
      }
    } catch (error) {
      return fail(
        bn
          ? `Meta মেসেজ পাঠানো যায়নি: ${error instanceof MetaApiError ? error.message : "নেটওয়ার্ক সমস্যা"}`
          : `Meta send failed: ${error instanceof MetaApiError ? error.message : "network error"}`,
      );
    }
  }

  const storedContent = text || (imageUrls.length > 0 ? "[Image]" : "[Voice message]");
  const message = await prisma.message.create({
    data: {
      workspaceId: workspace.id,
      conversationId: conversation.id,
      role: "AGENT",
      content: storedContent,
      externalId,
      deliveryStatus: "SENT",
      ...(imageUrls.length > 0 || audioUrls.length > 0
        ? {
            metadata: {
              ...(imageUrls.length > 0 ? { imageUrls } : {}),
              ...(audioUrls.length > 0 ? { audioUrls } : {}),
            } as unknown as Prisma.InputJsonValue,
          }
        : {}),
    },
  });
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      lastMessageAt: message.createdAt,
      unreadCount: 0,
      // A manual reply implies a human is handling this chat.
      humanTakeover: true,
      takeoverReason: conversation.takeoverReason ?? "Merchant replied manually",
    },
  });
  revalidatePath("/dashboard/inbox");
  return {
    ok: true,
    message: bn ? "রিপ্লাই পাঠানো হয়েছে" : "Reply sent",
    data: {
      id: message.id,
      role: "AGENT",
      content: message.content,
      metadata: message.metadata,
      createdAt: message.createdAt.toISOString(),
      createdAtText: formatDateTime(message.createdAt),
    },
  };
}
