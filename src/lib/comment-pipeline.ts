import type { Channel, CommentReplyStatus } from "@prisma/client";
import { prisma, isUniqueViolation } from "@/lib/prisma";
import { generateCommentReplies } from "@/lib/ai-engine";
import { commitCredit, refundCredit, reserveCredit } from "@/lib/credits";
import {
  fetchMetaPostContext,
  MetaApiError,
  replyToMetaComment,
  sendMetaPrivateReply,
  type NormalizedMetaComment,
} from "@/lib/meta";

function firstName(fullName: string | null): string | null {
  const first = fullName?.trim().split(/\s+/)[0];
  return first || null;
}

function errorText(error: unknown): string {
  if (error instanceof MetaApiError) return `Meta: ${error.message}`;
  return error instanceof Error ? error.message : String(error);
}

/** Make sure the public reply speaks to the commenter by name (@mention on Instagram). */
function addressByName(reply: string, comment: NormalizedMetaComment): string {
  if (!comment.authorName) return reply;
  if (comment.channelType === "INSTAGRAM") {
    const mention = `@${comment.authorName}`;
    return reply.toLowerCase().includes(mention.toLowerCase()) ? reply : `${mention} ${reply}`;
  }
  const name = firstName(comment.authorName)!;
  const trimmed = reply.trim();
  // Avoid double-naming when the AI already wrote the name in Bangla script (e.g. "ফারজানা, আপনার...")
  const alreadyAddressedInBangla = /^[\u0980-\u09FF]{2,20}\s*[,!]/.test(trimmed);
  if (trimmed.toLowerCase().includes(name.toLowerCase()) || alreadyAddressedInBangla) {
    return trimmed;
  }
  return `${name}, ${trimmed}`;
}

/**
 * Comment automation for Facebook Page posts and Instagram posts:
 *   1. de-duplicate on the comment id
 *   2. AI writes a short public reply (addressed by name) and a full inbox message (1 credit)
 *   3. post the public reply under the comment
 *   4. send the inbox message as a Private Reply, and file it in that customer's inbox
 *      conversation so the AI keeps the context when they answer in Messenger / Instagram.
 */
export async function handleMetaComment(channel: Channel, comment: NormalizedMetaComment): Promise<void> {
  let record;
  try {
    record = await prisma.comment.create({
      data: {
        workspaceId: channel.workspaceId,
        channelId: channel.id,
        externalId: comment.commentId,
        postId: comment.postId,
        authorId: comment.authorId,
        authorName: comment.authorName,
        text: comment.text.slice(0, 4000),
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return; // webhook retry
    throw error;
  }

  const finish = (status: CommentReplyStatus, data: { note?: string | null; publicReply?: string | null; publicReplyId?: string | null; inboxMessage?: string | null; conversationId?: string | null } = {}) =>
    prisma.comment.update({ where: { id: record.id }, data: { status, seenByHuman: status === "REPLIED", ...data } });

  const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: channel.workspaceId } });
  if (workspace.status === "SUSPENDED") return void (await finish("SKIPPED", { note: "Workspace suspended" }));
  if (!workspace.aiEnabled) return void (await finish("SKIPPED", { note: "AI auto-reply is off" }));
  if (!workspace.commentPublicReply && !workspace.commentInboxMessage) {
    return void (await finish("SKIPPED", { note: "Comment replies are turned off" }));
  }
  if (!channel.accessToken) return void (await finish("FAILED", { note: "Channel has no Page access token" }));
  const accessToken = channel.accessToken;

  const template = workspace.commentReplyTemplate?.trim() || null;
  const aiWritesPublic = workspace.commentPublicReply && !template;

  // --- 1. Write the texts (AI costs 1 credit) ---
  let publicReply: string | null = null;
  let inboxMessage: string | null = null;
  let bucket: Awaited<ReturnType<typeof reserveCredit>> = null;

  if (aiWritesPublic || workspace.commentInboxMessage) {
    bucket = await reserveCredit(workspace.id);
    if (!bucket) return void (await finish("SKIPPED", { note: "Message credits are exhausted" }));
    try {
      const postContext = comment.postId
        ? await fetchMetaPostContext({ channelType: comment.channelType, accessToken, postId: comment.postId })
        : { caption: null, imageUrl: null, permalink: null };

      const ai = await generateCommentReplies({
        workspace,
        channelType: comment.channelType,
        name: comment.channelType === "INSTAGRAM" ? comment.authorName : firstName(comment.authorName),
        comment: comment.text,
        postId: comment.postId,
        postPermalink: postContext.permalink,
        postCaption: postContext.caption,
        postImageUrl: postContext.imageUrl,
        writePublicReply: aiWritesPublic,
        writeInboxMessage: workspace.commentInboxMessage,
      });
      if (!ai.shouldReply) {
        await refundCredit(workspace.id, bucket);
        return void (await finish("SKIPPED", { note: "AI judged the comment as spam / tag-only" }));
      }
      publicReply = ai.publicReply;
      inboxMessage = ai.inboxMessage;
    } catch (error) {
      await refundCredit(workspace.id, bucket);
      console.error(`[comments] AI failed for comment ${comment.commentId}:`, error);
      return void (await finish("FAILED", { note: `AI reply failed (credit refunded): ${errorText(error).slice(0, 300)}` }));
    }
  }
  if (workspace.commentPublicReply && template) {
    const name = comment.channelType === "INSTAGRAM" ? comment.authorName : firstName(comment.authorName);
    publicReply = template.replace(/\{name\}/gi, name ?? "").replace(/\s+([,!.?])/g, "$1").trim();
  }
  if (publicReply) publicReply = addressByName(publicReply, comment);

  const errors: string[] = [];
  let sent = 0;
  let attempted = 0;

  // --- 2. Public reply under the comment ---
  let publicReplyId: string | null = null;
  if (publicReply) {
    attempted++;
    try {
      publicReplyId = (await replyToMetaComment({ channelType: comment.channelType, accessToken, commentId: comment.commentId, text: publicReply })).id;
      sent++;
    } catch (error) {
      errors.push(`Public reply: ${errorText(error)}`);
    }
  }

  // --- 3. Private reply to the inbox ---
  let conversationId: string | null = null;
  if (inboxMessage) {
    attempted++;
    try {
      const dm = await sendMetaPrivateReply({ channelType: comment.channelType, accessToken, commentId: comment.commentId, text: inboxMessage });
      inboxMessage = dm.text;
      sent++;
      if (dm.recipientId) {
        conversationId = await fileInInbox({
          channel,
          customerId: dm.recipientId,
          customerName: comment.authorName,
          commentText: comment.text,
          reply: dm.text,
          replyExternalId: dm.messageId,
          replyRole: "AI",
        });
      }
    } catch (error) {
      inboxMessage = null;
      errors.push(`Inbox message: ${errorText(error)}`);
    }
  }

  if (bucket) {
    if (sent > 0) await commitCredit(workspace.id, bucket, null, `AI comment reply (${comment.commentId})`);
    else await refundCredit(workspace.id, bucket);
  }

  const status: CommentReplyStatus = attempted === 0 ? "SKIPPED" : sent === attempted ? "REPLIED" : sent > 0 ? "PARTIAL" : "FAILED";
  if (errors.length) console.error(`[comments] Delivery errors for comment ${comment.commentId}:`, errors);
  await finish(status, {
    publicReply,
    publicReplyId,
    inboxMessage,
    conversationId,
    note: errors.length ? errors.join(" · ").slice(0, 1000) : attempted === 0 ? "AI wrote no reply" : null,
  });
}

/** Store the comment + private reply in the customer's inbox conversation (keyed by PSID / IGSID). */
async function fileInInbox(params: {
  channel: Channel;
  customerId: string;
  customerName: string | null;
  commentText: string;
  reply: string;
  replyExternalId: string | null;
  replyRole?: "AI" | "AGENT";
}): Promise<string> {
  const { channel } = params;
  const conversation = await prisma.conversation.upsert({
    where: { channelId_externalUserId: { channelId: channel.id, externalUserId: params.customerId } },
    create: {
      workspaceId: channel.workspaceId,
      channelId: channel.id,
      externalUserId: params.customerId,
      customerName: params.customerName,
    },
    update: {},
  });

  const now = Date.now();
  await prisma.$transaction([
    prisma.message.create({
      data: {
        workspaceId: channel.workspaceId,
        conversationId: conversation.id,
        role: "CUSTOMER",
        content: `[Commented on a post] ${params.commentText.slice(0, 3900)}`,
        createdAt: new Date(now - 1),
      },
    }),
    prisma.message.create({
      data: {
        workspaceId: channel.workspaceId,
        conversationId: conversation.id,
        role: params.replyRole ?? "AI",
        content: params.reply,
        externalId: params.replyExternalId,
        deliveryStatus: "SENT",
        createdAt: new Date(now),
      },
    }),
    prisma.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: new Date(now), unreadCount: { increment: 1 } },
    }),
  ]);
  return conversation.id;
}

export async function replyToCommentManually(params: {
  workspaceId: string;
  commentId: string;
  publicReply?: string;
  inboxMessage?: string;
}): Promise<{ status: CommentReplyStatus; note: string | null }> {
  const comment = await prisma.comment.findFirst({
    where: { id: params.commentId, workspaceId: params.workspaceId },
    include: { channel: true },
  });
  if (!comment) throw new Error("Comment not found");
  if (!comment.channel.accessToken) throw new Error("Channel has no Page access token");
  if (comment.channel.type !== "MESSENGER" && comment.channel.type !== "INSTAGRAM") {
    throw new Error("Manual comment replies are only supported for Facebook and Instagram");
  }

  const channelType = comment.channel.type;
  const accessToken = comment.channel.accessToken;
  const pubText = params.publicReply?.trim() || "";
  const dmText = params.inboxMessage?.trim() || "";
  if (!pubText && !dmText) throw new Error("Write a public reply or inbox message first");

  let nextPublicReply = comment.publicReply;
  let nextPublicReplyId = comment.publicReplyId;
  let nextInboxMessage = comment.inboxMessage;
  let nextConversationId = comment.conversationId;

  const errors: string[] = [];
  let attempted = 0;
  let sent = 0;

  if (pubText && !comment.publicReplyId) {
    attempted++;
    try {
      const res = await replyToMetaComment({
        channelType,
        accessToken,
        commentId: comment.externalId,
        text: pubText,
      });
      nextPublicReply = pubText;
      nextPublicReplyId = res.id;
      sent++;
    } catch (error) {
      errors.push(`Public reply: ${errorText(error)}`);
    }
  }

  if (dmText && !comment.inboxMessage) {
    attempted++;
    try {
      const dm = await sendMetaPrivateReply({
        channelType,
        accessToken,
        commentId: comment.externalId,
        text: dmText,
      });
      nextInboxMessage = dm.text;
      sent++;
      if (dm.recipientId) {
        nextConversationId = await fileInInbox({
          channel: comment.channel,
          customerId: dm.recipientId,
          customerName: comment.authorName,
          commentText: comment.text,
          reply: dm.text,
          replyExternalId: dm.messageId,
          replyRole: "AGENT",
        });
      }
    } catch (error) {
      errors.push(`Inbox message: ${errorText(error)}`);
    }
  }

  if (attempted === 0) {
    throw new Error("This comment already has a reply");
  }
  if (sent === 0 && errors.length > 0) {
    throw new Error(errors.join(" · ").slice(0, 400));
  }

  const status: CommentReplyStatus =
    errors.length === 0 && (Boolean(nextPublicReplyId) || Boolean(nextInboxMessage))
      ? nextPublicReplyId && nextInboxMessage
        ? "REPLIED"
        : comment.status === "PARTIAL" || (pubText && dmText) || comment.publicReplyId || comment.inboxMessage
          ? "REPLIED"
          : "REPLIED"
      : sent > 0
        ? "PARTIAL"
        : "FAILED";

  const note = errors.length > 0 ? errors.join(" · ").slice(0, 1000) : null;

  await prisma.comment.update({
    where: { id: comment.id },
    data: {
      publicReply: nextPublicReply,
      publicReplyId: nextPublicReplyId,
      inboxMessage: nextInboxMessage,
      conversationId: nextConversationId,
      status,
      note,
    },
  });

  return { status, note };
}
