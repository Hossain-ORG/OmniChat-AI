"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireModuleAction, requireSuperAdmin } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { deleteCloudinaryImageByUrl } from "@/lib/cloudinary";
import { sendAnnouncementNotification } from "@/lib/notifications";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import {
  announcementIdSchema,
  announcementSchema,
  announcementUpdateSchema,
} from "@/lib/validations/announcement";

export async function createAnnouncementAction(input: unknown): Promise<ActionResult> {
  await requireSuperAdmin();
  const lang = await getLang();
  const bn = lang === "bn";
  const parsed = validate(announcementSchema, input);
  if (!parsed.success) return parsed.result;

  const v = parsed.data;
  const created = await prisma.announcement.create({
    data: {
      title: v.title,
      description: v.description,
      category: v.category,
      version: v.version || null,
      attachmentUrl: v.attachmentUrl || null,
      attachmentName: v.attachmentName || null,
      attachmentType: v.attachmentType || null,
      isPinned: v.isPinned,
      isPublished: v.isPublished,
      publishedAt: new Date(),
    },
  });

  if (created.isPublished) {
    after(() => sendAnnouncementNotification({
      id: created.id,
      title: created.title,
      description: created.description,
      category: created.category,
    }));
  }

  revalidatePath("/admin/announcements");
  revalidatePath("/dashboard/announcements");
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: bn ? "অ্যানাউন্সমেন্ট তৈরি হয়েছে" : "Announcement published" };
}

export async function updateAnnouncementAction(input: unknown): Promise<ActionResult> {
  await requireSuperAdmin();
  const lang = await getLang();
  const bn = lang === "bn";
  const parsed = validate(announcementUpdateSchema, input);
  if (!parsed.success) return parsed.result;

  const { id, ...v } = parsed.data;
  const existing = await prisma.announcement.findUnique({ where: { id } });
  if (!existing) return fail(bn ? "অ্যানাউন্সমেন্ট পাওয়া যায়নি।" : "Announcement not found.");

  if (existing.attachmentUrl && existing.attachmentUrl !== (v.attachmentUrl || null)) {
    void deleteCloudinaryImageByUrl(existing.attachmentUrl);
  }

  const becomingPublished = !existing.isPublished && v.isPublished;
  const updated = await prisma.announcement.update({
    where: { id },
    data: {
      title: v.title,
      description: v.description,
      category: v.category,
      version: v.version || null,
      attachmentUrl: v.attachmentUrl || null,
      attachmentName: v.attachmentName || null,
      attachmentType: v.attachmentType || null,
      isPinned: v.isPinned,
      isPublished: v.isPublished,
      ...(becomingPublished ? { publishedAt: new Date() } : {}),
    },
  });

  // Unpublished: take its bell row away too.
  if (existing.isPublished && !v.isPublished) {
    await prisma.notification.deleteMany({ where: { dedupeKey: `announcement:${updated.id}` } }).catch(() => undefined);
  }

  if (becomingPublished) {
    after(() => sendAnnouncementNotification({
      id: updated.id,
      title: updated.title,
      description: updated.description,
      category: updated.category,
    }));
  }

  revalidatePath("/admin/announcements");
  revalidatePath("/dashboard/announcements");
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: bn ? "অ্যানাউন্সমেন্ট আপডেট হয়েছে" : "Announcement updated" };
}

export async function deleteAnnouncementAction(input: unknown): Promise<ActionResult> {
  await requireSuperAdmin();
  const lang = await getLang();
  const bn = lang === "bn";
  const parsed = validate(announcementIdSchema, input);
  if (!parsed.success) return parsed.result;

  const existing = await prisma.announcement.findUnique({ where: { id: parsed.data.id } });
  if (!existing) return fail(bn ? "অ্যানাউন্সমেন্ট পাওয়া যায়নি।" : "Announcement not found.");

  await prisma.announcement.delete({ where: { id: existing.id } });
  // Its bell row goes too, so nobody opens a deleted announcement.
  await prisma.notification.deleteMany({ where: { dedupeKey: `announcement:${existing.id}` } }).catch(() => undefined);
  if (existing.attachmentUrl) {
    void deleteCloudinaryImageByUrl(existing.attachmentUrl);
  }

  revalidatePath("/admin/announcements");
  revalidatePath("/dashboard/announcements");
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: bn ? "অ্যানাউন্সমেন্ট ডিলিট করা হয়েছে" : "Announcement deleted" };
}

export async function markAnnouncementsReadAction(): Promise<ActionResult> {
  const guard = await requireModuleAction("announcements");
  if (guard.denied) return guard.denied;
  const { workspace } = guard.ctx;
  const unread = await prisma.announcement.findMany({
    where: {
      isPublished: true,
      reads: { none: { workspaceId: workspace.id } },
    },
    select: { id: true },
  });

  if (unread.length > 0) {
    await prisma.announcementRead.createMany({
      data: unread.map((a) => ({ announcementId: a.id, workspaceId: workspace.id })),
      skipDuplicates: true,
    });
  }

  revalidatePath("/dashboard/announcements");
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}
