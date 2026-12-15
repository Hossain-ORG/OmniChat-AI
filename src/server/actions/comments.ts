"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { requireModuleAction } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { getLang } from "@/lib/i18n-server";
import { replyToCommentManually } from "@/lib/comment-pipeline";
import { sendWorkspaceCommentNotification } from "@/lib/notifications";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { prisma } from "@/lib/prisma";
import { MetaApiError, setMetaCommentHidden } from "@/lib/meta";
import { idSchema } from "@/lib/validations/common";

const replyCommentSchema = z
  .object({
    commentId: idSchema,
    publicReply: z.string().trim().max(2000).optional().default(""),
    inboxMessage: z.string().trim().max(2000).optional().default(""),
  })
  .refine((v) => v.publicReply.length > 0 || v.inboxMessage.length > 0, {
    message: "Write a public reply or an inbox message",
  });

export async function replyCommentAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("comments"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(replyCommentSchema, input);
  if (!v.success) return v.result;

  try {
    await replyToCommentManually({
      workspaceId: workspace.id,
      commentId: v.data.commentId,
      publicReply: v.data.publicReply,
      inboxMessage: v.data.inboxMessage,
    });
  } catch (error) {
    return fail(
      error instanceof Error
        ? error.message
        : bn
          ? "কমেন্টের রিপ্লাই পাঠানো যায়নি"
          : "Could not send comment reply",
    );
  }

  // The unreplied-comment badge changed: update it live in every open tab of this workspace.
  after(() => sendWorkspaceCommentNotification(workspace.id));

  revalidatePath("/dashboard/comments");
  revalidatePath("/dashboard/inbox");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "comment.reply", summary: "" });
  return {
    ok: true,
    message: bn ? "কমেন্টের রিপ্লাই পাঠানো হয়েছে" : "Comment reply sent",
  };
}

const hideCommentSchema = z.object({ commentId: idSchema, hidden: z.boolean() });

/** Hide or unhide a comment on Facebook / Instagram (also undoes an automatic hide). */
export async function setCommentHiddenAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("comments"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(hideCommentSchema, input);
  if (!v.success) return v.result;

  const comment = await prisma.comment.findFirst({
    where: { id: v.data.commentId, workspaceId: workspace.id },
    include: { channel: { select: { type: true, accessToken: true } } },
  });
  if (!comment) return fail(bn ? "কমেন্ট পাওয়া যায়নি" : "Comment not found");
  const channelType = comment.channel.type;
  if ((channelType !== "MESSENGER" && channelType !== "INSTAGRAM") || !comment.channel.accessToken) {
    return fail(bn ? "এই চ্যানেলের কমেন্ট হাইড করা যায় না" : "Comments on this channel cannot be hidden");
  }

  try {
    await setMetaCommentHidden({
      channelType,
      accessToken: comment.channel.accessToken,
      commentId: comment.externalId,
      hidden: v.data.hidden,
    });
  } catch (error) {
    const detail = error instanceof MetaApiError ? error.message : "";
    return fail(
      (bn ? "Facebook/Instagram থেকে পরিবর্তন করা যায়নি" : "Facebook/Instagram refused the change") + (detail ? `: ${detail}` : ""),
    );
  }

  await prisma.comment.update({
    where: { id: comment.id },
    data: v.data.hidden
      ? { hidden: true, hiddenReason: "MANUAL", seenByHuman: true }
      : { hidden: false, hiddenReason: null, seenByHuman: true },
  });
  after(() => sendWorkspaceCommentNotification(workspace.id));
  revalidatePath("/dashboard/comments");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "comment.hide", summary: v.data.hidden ? "hidden" : "visible", targetType: "comment", targetId: v.data.commentId });
  return {
    ok: true,
    message: v.data.hidden
      ? bn
        ? "কমেন্টটি হাইড করা হয়েছে"
        : "Comment hidden"
      : bn
        ? "কমেন্টটি আবার সবার জন্য দেখা যাবে"
        : "Comment is visible again",
  };
}
