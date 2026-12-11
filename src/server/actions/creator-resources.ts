"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireWorkspace } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { deleteCloudinaryImageByUrl } from "@/lib/cloudinary";
import { idSchema } from "@/lib/validations/common";
import { BUSINESS_TYPES } from "@/lib/validations/settings";

const onboardingSchema = z.object({
  businessType: z.enum(BUSINESS_TYPES),
});

export async function completeOnboardingAction(input: unknown): Promise<ActionResult> {
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const v = validate(onboardingSchema, input);
  if (!v.success) return v.result;

  await prisma.workspace.update({
    where: { id: workspace.id },
    data: {
      businessType: v.data.businessType,
      onboardingCompleted: true,
    },
  });

  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: bn ? "প্রোফাইল ধরন সেট হয়েছে!" : "Profile type saved!",
  };
}

const creatorResourceSchema = z.object({
  postId: z.string().trim().min(1, "Select a post"),
  channelType: z.enum(["MESSENGER", "INSTAGRAM"]).default("MESSENGER"),
  postPermalink: z.string().trim().max(500).optional().or(z.literal("")),
  postCaption: z.string().trim().max(1000).optional().or(z.literal("")),
  postImageUrl: z.string().trim().max(1000).optional().or(z.literal("")),
  title: z.string().trim().min(2).max(120),
  messageText: z.string().trim().min(1).max(2000),
  resourceUrl: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .or(z.literal(""))
    .refine((v) => !v || /^https?:\/\/\S+/i.test(v), "Enter a valid http(s) link"),
  fileUrl: z.string().trim().max(1000).optional().or(z.literal("")),
  fileName: z.string().trim().max(200).optional().or(z.literal("")),
  fileType: z.enum(["image", "document", ""]).optional().or(z.literal("")),
  sendToInbox: z.boolean().default(true),
  triggerMode: z.enum(["AI_INTENT", "KEYWORDS", "ALL"]).default("AI_INTENT"),
  keywords: z.string().trim().max(500).optional().or(z.literal("")),
  publicReplyText: z.string().trim().max(300).optional().or(z.literal("")),
  aiFollowupEnabled: z.boolean().default(true),
  isActive: z.boolean().default(true),
});

const creatorResourceUpdateSchema = creatorResourceSchema.extend({
  id: idSchema,
});

export async function createCreatorResourceAction(input: unknown): Promise<ActionResult> {
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const v = validate(creatorResourceSchema, input);
  if (!v.success) return v.result;

  const existingForPost = await prisma.creatorPostResource.findUnique({
    where: { workspaceId_postId: { workspaceId: workspace.id, postId: v.data.postId } },
    select: { id: true },
  });
  if (existingForPost) {
    return fail(
      bn
        ? "এই পোস্টের জন্য ইতিমধ্যেই একটি রিসোর্স সেট করা আছে।"
        : "A resource automation already exists for this post.",
    );
  }

  await prisma.creatorPostResource.create({
    data: {
      workspaceId: workspace.id,
      postId: v.data.postId,
      channelType: v.data.channelType,
      postPermalink: v.data.postPermalink || null,
      postCaption: v.data.postCaption || null,
      postImageUrl: v.data.postImageUrl || null,
      title: v.data.title,
      messageText: v.data.messageText,
      resourceUrl: v.data.resourceUrl || null,
      fileUrl: v.data.fileUrl || null,
      fileName: v.data.fileName || null,
      fileType: v.data.fileType || null,
      sendToInbox: v.data.sendToInbox,
      triggerMode: v.data.triggerMode,
      keywords: v.data.keywords || null,
      publicReplyText: v.data.publicReplyText || null,
      aiFollowupEnabled: v.data.aiFollowupEnabled,
      isActive: v.data.isActive,
    },
  });

  revalidatePath("/dashboard/creator-resources");
  revalidatePath("/dashboard");
  return { ok: true, message: bn ? "পোস্ট রিসোর্স তৈরি হয়েছে" : "Post resource created" };
}

export async function updateCreatorResourceAction(input: unknown): Promise<ActionResult> {
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const v = validate(creatorResourceUpdateSchema, input);
  if (!v.success) return v.result;

  const existing = await prisma.creatorPostResource.findFirst({
    where: { id: v.data.id, workspaceId: workspace.id },
  });
  if (!existing) return fail(bn ? "রিসোর্স পাওয়া যায়নি" : "Resource not found");

  await prisma.creatorPostResource.update({
    where: { id: existing.id },
    data: {
      postId: v.data.postId,
      channelType: v.data.channelType,
      postPermalink: v.data.postPermalink || null,
      postCaption: v.data.postCaption || null,
      postImageUrl: v.data.postImageUrl || null,
      title: v.data.title,
      messageText: v.data.messageText,
      resourceUrl: v.data.resourceUrl || null,
      fileUrl: v.data.fileUrl || null,
      fileName: v.data.fileName || null,
      fileType: v.data.fileType || null,
      sendToInbox: v.data.sendToInbox,
      triggerMode: v.data.triggerMode,
      keywords: v.data.keywords || null,
      publicReplyText: v.data.publicReplyText || null,
      aiFollowupEnabled: v.data.aiFollowupEnabled,
      isActive: v.data.isActive,
    },
  });

  if (existing.fileUrl && existing.fileUrl !== v.data.fileUrl) {
    await deleteCloudinaryImageByUrl(existing.fileUrl);
  }

  revalidatePath("/dashboard/creator-resources");
  revalidatePath("/dashboard");
  return { ok: true, message: bn ? "পোস্ট রিসোর্স আপডেট হয়েছে" : "Post resource updated" };
}

export async function toggleCreatorResourceAction(input: unknown): Promise<ActionResult> {
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const v = validate(z.object({ id: idSchema, isActive: z.boolean() }), input);
  if (!v.success) return v.result;

  const existing = await prisma.creatorPostResource.findFirst({
    where: { id: v.data.id, workspaceId: workspace.id },
  });
  if (!existing) return fail(bn ? "রিসোর্স পাওয়া যায়নি" : "Resource not found");

  await prisma.creatorPostResource.update({
    where: { id: existing.id },
    data: { isActive: v.data.isActive },
  });

  revalidatePath("/dashboard/creator-resources");
  return {
    ok: true,
    message: v.data.isActive
      ? bn ? "রিসোর্স চালু হয়েছে" : "Resource enabled"
      : bn ? "রিসোর্স বন্ধ করা হয়েছে" : "Resource paused",
  };
}

export async function deleteCreatorResourceAction(input: unknown): Promise<ActionResult> {
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const v = validate(z.object({ id: idSchema }), input);
  if (!v.success) return v.result;

  const existing = await prisma.creatorPostResource.findFirst({
    where: { id: v.data.id, workspaceId: workspace.id },
  });
  if (!existing) return fail(bn ? "রিসোর্স পাওয়া যায়নি" : "Resource not found");

  await prisma.creatorPostResource.delete({ where: { id: existing.id } });
  if (existing.fileUrl) {
    await deleteCloudinaryImageByUrl(existing.fileUrl);
  }

  revalidatePath("/dashboard/creator-resources");
  revalidatePath("/dashboard");
  return { ok: true, message: bn ? "পোস্ট রিসোর্স মুছে ফেলা হয়েছে" : "Post resource deleted" };
}
