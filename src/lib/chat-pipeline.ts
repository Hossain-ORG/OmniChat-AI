import type { ChannelType } from "@prisma/client";
import { prisma, isUniqueViolation } from "@/lib/prisma";
import { runAiEngine } from "@/lib/ai-engine";
import { commitCredit, refundCredit, reserveCredit } from "@/lib/credits";

export type InboundStatus =
  | "REPLIED" // AI replied (1 credit spent)
  | "PAUSED_HUMAN" // human takeover active – no AI reply
  | "AI_DISABLED" // merchant switched AI off for the workspace
  | "SUSPENDED" // workspace suspended by a platform admin
  | "NO_CREDITS" // credit balance is 0 – no AI reply
  | "DUPLICATE" // webhook retry for a message we already stored
  | "ERROR"; // AI generation or delivery failed (credit refunded)

export interface InboundMessageInput {
  workspaceId: string;
  channelId: string;
  channelType: ChannelType;
  externalUserId: string;
  text: string;
  externalMessageId?: string | null;
  customerName?: string | null;
  /**
   * Delivers the AI reply to the customer (e.g. Meta Send API). Omit for channels where the
   * reply is returned in the HTTP response (website widget). Throwing marks delivery as failed.
   */
  deliver?: (text: string) => Promise<{ externalId?: string | null } | void>;
}

export interface InboundResult {
  status: InboundStatus;
  conversationId: string | null;
  customerMessage?: { id: string; content: string; createdAt: Date };
  reply?: { id: string; content: string; createdAt: Date };
  humanTakeover: boolean;
  createdOrderIds: string[];
  error?: string;
}

/**
 * Unified inbound pipeline shared by all channels:
 * persist customer message → check AI enabled / human takeover / credits →
 * run AI engine (with tool calling) → deliver → persist reply → charge 1 credit.
 */
export async function handleInboundMessage(input: InboundMessageInput): Promise<InboundResult> {
  const text = input.text.trim().slice(0, 4000);

  const conversation = await prisma.conversation.upsert({
    where: { channelId_externalUserId: { channelId: input.channelId, externalUserId: input.externalUserId } },
    create: {
      workspaceId: input.workspaceId,
      channelId: input.channelId,
      externalUserId: input.externalUserId,
      customerName: input.customerName ?? null,
    },
    update: input.customerName ? { customerName: input.customerName } : {},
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
    data: { lastMessageAt: customerMessage.createdAt, unreadCount: { increment: 1 } },
  });

  const base = {
    conversationId: conversation.id,
    customerMessage: { id: customerMessage.id, content: customerMessage.content, createdAt: customerMessage.createdAt },
    createdOrderIds: [] as string[],
  };

  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: input.workspaceId },
    select: { aiEnabled: true, status: true },
  });
  if (workspace.status === "SUSPENDED") return { ...base, status: "SUSPENDED", humanTakeover: conversation.humanTakeover };
  if (!workspace.aiEnabled) return { ...base, status: "AI_DISABLED", humanTakeover: conversation.humanTakeover };
  if (conversation.humanTakeover) return { ...base, status: "PAUSED_HUMAN", humanTakeover: true };

  const bucket = await reserveCredit(input.workspaceId);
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
    const result = await runAiEngine({ workspaceId: input.workspaceId, conversationId: conversation.id });

    let externalId: string | null = null;
    if (input.deliver) {
      const delivered = await input.deliver(result.reply);
      externalId = delivered?.externalId ?? null;
    }

    const reply = await prisma.message.create({
      data: {
        workspaceId: input.workspaceId,
        conversationId: conversation.id,
        role: "AI",
        content: result.reply,
        externalId,
        deliveryStatus: "SENT",
      },
    });
    await prisma.conversation.update({ where: { id: conversation.id }, data: { lastMessageAt: reply.createdAt } });
    await commitCredit(input.workspaceId, bucket, reply.id);

    return {
      ...base,
      status: "REPLIED",
      reply: { id: reply.id, content: reply.content, createdAt: reply.createdAt },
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
    return { ...base, status: "ERROR", humanTakeover: conversation.humanTakeover, error: message };
  }
}
