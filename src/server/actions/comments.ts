"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { requireWorkspace } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { replyToCommentManually } from "@/lib/comment-pipeline";
import { sendWorkspaceCommentNotification } from "@/lib/notifications";
import { fail, validate, type ActionResult } from "@/lib/action-result";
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
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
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
  return {
    ok: true,
    message: bn ? "কমেন্টের রিপ্লাই পাঠানো হয়েছে" : "Comment reply sent",
  };
}
