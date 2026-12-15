"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireModuleAction } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { canEditModule } from "@/lib/permissions";
import { sendAgentTypingEvent, sendChatAssignedNotification } from "@/lib/notifications";
import { idSchema } from "@/lib/validations/common";
import { getLang } from "@/lib/i18n-server";
import { MetaApiError, sendMetaAudioMessage, sendMetaImageMessage, sendMetaTextMessage } from "@/lib/meta";
import { formatDateTime } from "@/lib/utils";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { agentReplySchema, takeoverSchema } from "@/lib/validations/inbox";

export async function setHumanTakeoverAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("inbox"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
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
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "inbox.takeover", summary: `${conversation.customerName ?? ""} → ${enabled ? "human" : "AI"}`, targetType: "conversation", targetId: conversation.id });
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
  const [guard, lang] = await Promise.all([requireModuleAction("inbox"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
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
      actorUserId: user.id,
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
      // A manual reply implies a human is handling this chat (and, if nobody has it yet, that it's this person).
      humanTakeover: true,
      ...(conversation.assignedToId ? {} : { assignedToId: user.id }),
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

const assignSchema = z.object({ conversationId: idSchema, assigneeId: idSchema.nullable() });

/** Assign a chat to a team member who can use the inbox (or unassign it with null). */
export async function assignConversationAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("inbox"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(assignSchema, input);
  if (!v.success) return v.result;

  const conversation = await prisma.conversation.findFirst({
    where: { id: v.data.conversationId, workspaceId: workspace.id },
    select: { id: true, customerName: true, externalUserId: true },
  });
  if (!conversation) return fail(bn ? "কনভারসেশন পাওয়া যায়নি" : "Conversation not found");

  let assigneeName: string | null = null;
  if (v.data.assigneeId) {
    const member = await prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: v.data.assigneeId, workspaceId: workspace.id } },
      select: { role: true, permissions: true, user: { select: { name: true } } },
    });
    if (!member || !canEditModule(member, "inbox")) {
      return fail(bn ? "এই মেম্বারের ইনবক্সের অনুমতি নেই" : "This member can't use the inbox");
    }
    assigneeName = member.user.name;
  }

  await prisma.conversation.update({ where: { id: conversation.id }, data: { assignedToId: v.data.assigneeId } });
  const customer = conversation.customerName ?? `Visitor ${conversation.externalUserId.slice(-5)}`;
  await logActivity({
    workspaceId: workspace.id,
    actorUserId: user.id,
    action: "inbox.assign",
    summary: `${customer} → ${assigneeName ?? "—"}`,
    targetType: "conversation",
    targetId: conversation.id,
  });
  if (v.data.assigneeId && v.data.assigneeId !== user.id) {
    await sendChatAssignedNotification({
      workspaceId: workspace.id,
      conversationId: conversation.id,
      assigneeId: v.data.assigneeId,
      customerName: customer,
      byName: user.name,
    });
  }
  revalidatePath("/dashboard/inbox");
  return {
    ok: true,
    message: assigneeName
      ? bn
        ? `চ্যাটটি ${assigneeName}-কে দেওয়া হয়েছে`
        : `Assigned to ${assigneeName}`
      : bn
        ? "অ্যাসাইন সরানো হয়েছে"
        : "Unassigned",
  };
}

const typingSchema = z.object({ conversationId: idSchema });

/** Called (throttled) while a team member types a reply, so teammates see "X is typing". */
export async function agentTypingAction(input: unknown): Promise<void> {
  const guard = await requireModuleAction("inbox");
  if (guard.denied) return;
  const { workspace, user } = guard.ctx;
  const v = typingSchema.safeParse(input);
  if (!v.success) return;
  const ok = await prisma.conversation.count({ where: { id: v.data.conversationId, workspaceId: workspace.id } });
  if (!ok) return;
  await sendAgentTypingEvent({ workspaceId: workspace.id, conversationId: v.data.conversationId, userId: user.id, name: user.name });
}
