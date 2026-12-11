"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSuperAdminOrNull } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { sendSupportReplyPushNotification } from "@/lib/notifications";
import { fail, validate, type ActionResult } from "@/lib/action-result";

const replySchema = z.object({
  threadId: z.string().min(1),
  text: z.string().trim().min(1).max(2000),
});

const toggleSchema = z.object({
  threadId: z.string().min(1),
  resumeAi: z.boolean(),
});

export async function sendAdminSupportReplyAction(input: unknown): Promise<ActionResult> {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  if (!admin) return fail(bn ? "অনুমতি নেই" : "Forbidden");

  const v = validate(replySchema, input);
  if (!v.success) return v.result;

  const thread = await prisma.supportThread.findUnique({ where: { id: v.data.threadId } });
  if (!thread) return fail(bn ? "চ্যাট পাওয়া যায়নি" : "Thread not found");

  await prisma.$transaction([
    prisma.supportMessage.create({
      data: {
        threadId: thread.id,
        role: "ADMIN",
        content: v.data.text,
        senderId: admin.id,
      },
    }),
    prisma.supportThread.update({
      where: { id: thread.id },
      data: {
        needsAdmin: true,
        unreadByAdmin: 0,
        unreadByUser: { increment: 1 },
        lastMessageAt: new Date(),
      },
    }),
  ]);

  await sendSupportReplyPushNotification({
    workspaceId: thread.workspaceId,
    preview: v.data.text,
  }).catch(() => undefined);

  revalidatePath("/admin", "layout");
  revalidatePath("/admin/support");
  return { ok: true, message: bn ? "রিপ্লাই পাঠানো হয়েছে" : "Reply sent" };
}

export async function toggleSupportAiAction(input: unknown): Promise<ActionResult> {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  if (!admin) return fail(bn ? "অনুমতি নেই" : "Forbidden");

  const v = validate(toggleSchema, input);
  if (!v.success) return v.result;

  const thread = await prisma.supportThread.findUnique({ where: { id: v.data.threadId } });
  if (!thread) return fail(bn ? "চ্যাট পাওয়া যায়নি" : "Thread not found");

  await prisma.$transaction([
    prisma.supportThread.update({
      where: { id: thread.id },
      data: {
        needsAdmin: !v.data.resumeAi,
        unreadByAdmin: 0,
        ...(v.data.resumeAi ? { handoverReason: null } : {}),
      },
    }),
    prisma.supportMessage.create({
      data: {
        threadId: thread.id,
        role: "SYSTEM",
        content: v.data.resumeAi
          ? `${admin.name} resumed AI support`
          : `${admin.name} took over support chat`,
      },
    }),
  ]);

  revalidatePath("/admin", "layout");
  revalidatePath("/admin/support");
  return {
    ok: true,
    message: v.data.resumeAi
      ? bn
        ? "AI সাপোর্ট আবার চালু হয়েছে"
        : "AI support resumed"
      : bn
        ? "অ্যাডমিন চ্যাটটি নিয়েছেন"
        : "Admin took over chat",
  };
}
