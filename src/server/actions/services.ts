"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireModuleAction } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { getLang } from "@/lib/i18n-server";
import { deleteCloudinaryImageByUrl } from "@/lib/cloudinary";
import { parseProductImages } from "@/lib/product-variants";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { emptyToNull } from "@/lib/validations/common";
import {
  serviceIdSchema,
  servicePostLinksSchema,
  serviceSchema,
  serviceToggleSchema,
  serviceUpdateSchema,
} from "@/lib/validations/service";

const OPTIONAL_TEXT = ["category", "duration", "packages", "description", "imageUrl"] as const;

function normalizeServicePayload(v: {
  title: string;
  category?: string;
  price: number;
  duration?: string;
  packages?: string;
  description?: string;
  imageUrl?: string;
  images?: Array<{ url: string; variant?: string }>;
  isActive: boolean;
}) {
  const { images, ...rest } = v;
  const cleaned = emptyToNull(rest, OPTIONAL_TEXT);

  const cleanImages = (images ?? [])
    .map((img) => ({
      url: img.url.trim(),
      ...(img.variant?.trim() ? { variant: img.variant.trim() } : {}),
    }))
    .filter((img) => img.url);

  const primaryUrl = cleanImages[0]?.url ?? cleaned.imageUrl ?? null;

  return {
    ...cleaned,
    imageUrl: primaryUrl,
    images: cleanImages.length > 0 ? (cleanImages as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
  };
}

export async function createServiceAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("services"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(serviceSchema, input);
  if (!v.success) return v.result;

  await prisma.service.create({
    data: { workspaceId: workspace.id, ...normalizeServicePayload(v.data) },
  });
  revalidatePath("/dashboard/services");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "service.create", summary: v.data.title, targetType: "service" });
  return { ok: true, message: bn ? "সার্ভিস যোগ হয়েছে" : "Service added" };
}

export async function updateServiceAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("services"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(serviceUpdateSchema, input);
  if (!v.success) return v.result;
  const { id, ...rest } = v.data;

  const existing = await prisma.service.findFirst({ where: { id, workspaceId: workspace.id } });
  if (!existing) return fail(bn ? "সার্ভিস পাওয়া যায়নি" : "Service not found");

  const payload = normalizeServicePayload(rest);
  await prisma.service.update({ where: { id }, data: payload });

  const oldUrls = new Set(parseProductImages(existing).map((i) => i.url));
  const newUrls = new Set(
    Array.isArray(payload.images)
      ? (payload.images as Array<{ url: string }>).map((i) => i.url)
      : payload.imageUrl
        ? [payload.imageUrl]
        : [],
  );
  for (const oldUrl of oldUrls) {
    if (!newUrls.has(oldUrl)) {
      await deleteCloudinaryImageByUrl(oldUrl);
    }
  }

  revalidatePath("/dashboard/services");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "service.update", summary: existing.title, targetType: "service", targetId: id });
  return { ok: true, message: bn ? "সার্ভিস আপডেট হয়েছে" : "Service updated" };
}

export async function setServiceActiveAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("services"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(serviceToggleSchema, input);
  if (!v.success) return v.result;

  const existing = await prisma.service.findFirst({ where: { id: v.data.id, workspaceId: workspace.id } });
  if (!existing) return fail(bn ? "সার্ভিস পাওয়া যায়নি" : "Service not found");

  await prisma.service.update({ where: { id: v.data.id }, data: { isActive: v.data.isActive } });
  revalidatePath("/dashboard/services");
  return {
    ok: true,
    message: v.data.isActive
      ? bn
        ? "AI এখন এই সার্ভিস দেখাবে"
        : "Service visible to AI"
      : bn
        ? "সার্ভিস AI থেকে লুকানো হয়েছে"
        : "Service hidden from AI",
  };
}

export async function deleteServiceAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("services"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(serviceIdSchema, input);
  if (!v.success) return v.result;

  const existing = await prisma.service.findFirst({ where: { id: v.data.id, workspaceId: workspace.id } });
  if (!existing) return fail(bn ? "সার্ভিস পাওয়া যায়নি" : "Service not found");

  await prisma.service.delete({ where: { id: v.data.id } });
  for (const img of parseProductImages(existing)) {
    await deleteCloudinaryImageByUrl(img.url);
  }
  revalidatePath("/dashboard/services");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "service.delete", summary: existing.title, targetType: "service", targetId: v.data.id });
  return { ok: true, message: bn ? "সার্ভিস ডিলিট হয়েছে" : "Service deleted" };
}

export async function updateServicePostLinksAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("services"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(servicePostLinksSchema, input);
  if (!v.success) return v.result;

  const existing = await prisma.service.findFirst({ where: { id: v.data.id, workspaceId: workspace.id } });
  if (!existing) return fail(bn ? "সার্ভিস পাওয়া যায়নি" : "Service not found");

  const cleaned = Array.from(
    new Set(
      v.data.linkedPostUrls
        .map((u) => u.trim())
        .filter((u) => u.length >= 4),
    ),
  );

  await prisma.service.update({
    where: { id: v.data.id },
    data: { linkedPostUrls: cleaned },
  });

  revalidatePath("/dashboard/services");
  return {
    ok: true,
    message: bn ? "পোস্ট লিংক সংরক্ষণ হয়েছে" : "Linked posts updated",
  };
}
