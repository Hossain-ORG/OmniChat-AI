"use server";

import { z } from "zod";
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
import { csvImportSchema, productIdSchema, productSchema, productToggleSchema, productUpdateSchema } from "@/lib/validations/product";

const OPTIONAL_TEXT = ["category", "description", "imageUrl", "variants", "productUrl"] as const;

function normalizeProductPayload(v: {
  title: string;
  category?: string;
  price: number;
  stock: number;
  description?: string;
  imageUrl?: string;
  images?: Array<{ url: string; variant?: string; stock?: number }>;
  variantStocks?: Array<{ variant: string; stock: number }>;
  variants?: string;
  productUrl?: string;
  isActive: boolean;
}) {
  const { images, variantStocks, ...rest } = v;
  const cleaned = emptyToNull(rest, OPTIONAL_TEXT);

  const cleanImages = (images ?? [])
    .map((img) => ({
      url: img.url.trim(),
      ...(img.variant?.trim() ? { variant: img.variant.trim() } : {}),
      ...(typeof img.stock === "number" && Number.isFinite(img.stock) ? { stock: Math.max(0, Math.floor(img.stock)) } : {}),
    }))
    .filter((img) => img.url);

  const primaryUrl = cleanImages[0]?.url ?? cleaned.imageUrl ?? null;

  const derivedFromImages = cleanImages
    .filter((img) => img.variant && typeof img.stock === "number")
    .map((img) => ({ variant: img.variant as string, stock: img.stock as number }));

  const rawVariantStocks =
    (variantStocks ?? []).length > 0 ? variantStocks ?? [] : derivedFromImages;

  const cleanVariantStocks = rawVariantStocks
    .map((vs) => ({ variant: vs.variant.trim(), stock: Math.max(0, Math.floor(vs.stock)) }))
    .filter((vs) => vs.variant);

  const imageOnlyStockSum = cleanImages.some((i) => typeof i.stock === "number")
    ? cleanImages.reduce((sum, i) => sum + (typeof i.stock === "number" ? i.stock : 0), 0)
    : null;

  const effectiveStock =
    cleanVariantStocks.length > 0
      ? cleanVariantStocks.reduce((sum, item) => sum + item.stock, 0)
      : imageOnlyStockSum !== null
        ? imageOnlyStockSum
        : cleaned.stock;

  return {
    ...cleaned,
    stock: effectiveStock,
    imageUrl: primaryUrl,
    images: cleanImages.length > 0 ? (cleanImages as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
    variantStocks: cleanVariantStocks.length > 0 ? (cleanVariantStocks as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
  };
}

export async function createProductAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("products"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(productSchema, input);
  if (!v.success) return v.result;

  await prisma.product.create({
    data: {
      ...normalizeProductPayload(v.data),
      workspaceId: workspace.id,
    },
  });
  revalidatePath("/dashboard/products");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "product.create", summary: v.data.title, targetType: "product" });
  return { ok: true, message: bn ? `“${v.data.title}” প্রোডাক্ট লিস্টে যোগ হয়েছে` : `“${v.data.title}” added to your catalog` };
}

export async function updateProductAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("products"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(productUpdateSchema, input);
  if (!v.success) return v.result;
  const { id, ...data } = v.data;

  const existing = await prisma.product.findFirst({
    where: { id, workspaceId: workspace.id },
    select: { imageUrl: true, images: true },
  });
  if (!existing) return fail(bn ? "প্রোডাক্ট পাওয়া যায়নি" : "Product not found");

  const payload = normalizeProductPayload(data);
  await prisma.product.updateMany({ where: { id, workspaceId: workspace.id }, data: payload });

  const oldUrls = new Set(parseProductImages(existing).map((i) => i.url));
  const newUrls = new Set(
    (Array.isArray(data.images) ? data.images.map((i) => i.url) : payload.imageUrl ? [payload.imageUrl] : []).filter(Boolean),
  );
  for (const oldUrl of oldUrls) {
    if (!newUrls.has(oldUrl)) {
      await deleteCloudinaryImageByUrl(oldUrl);
    }
  }

  revalidatePath("/dashboard/products");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "product.update", summary: data.title ?? "", targetType: "product", targetId: id });
  return { ok: true, message: bn ? "প্রোডাক্ট আপডেট হয়েছে" : "Product updated" };
}

export async function setProductActiveAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("products"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(productToggleSchema, input);
  if (!v.success) return v.result;

  const result = await prisma.product.updateMany({
    where: { id: v.data.id, workspaceId: workspace.id },
    data: { isActive: v.data.isActive },
  });
  if (result.count === 0) return fail(bn ? "প্রোডাক্ট পাওয়া যায়নি" : "Product not found");
  revalidatePath("/dashboard/products");
  return {
    ok: true,
    message: v.data.isActive
      ? bn
        ? "প্রোডাক্টটি এখন AI দেখতে পাবে"
        : "Product is now visible to the AI"
      : bn
        ? "প্রোডাক্টটি AI থেকে লুকানো হয়েছে"
        : "Product hidden from the AI",
  };
}

export async function deleteProductAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("products"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(productIdSchema, input);
  if (!v.success) return v.result;

  const existing = await prisma.product.findFirst({
    where: { id: v.data.id, workspaceId: workspace.id },
    select: { title: true, imageUrl: true, images: true },
  });
  if (!existing) return fail(bn ? "প্রোডাক্ট পাওয়া যায়নি" : "Product not found");

  // Order items keep a title/price snapshot; their productId becomes NULL.
  await prisma.product.deleteMany({ where: { id: v.data.id, workspaceId: workspace.id } });
  for (const img of parseProductImages(existing)) {
    await deleteCloudinaryImageByUrl(img.url);
  }
  revalidatePath("/dashboard/products");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "product.delete", summary: existing.title, targetType: "product", targetId: v.data.id });
  return { ok: true, message: bn ? "প্রোডাক্ট মুছে ফেলা হয়েছে" : "Product deleted" };
}

export async function importProductsCsvAction(input: unknown): Promise<ActionResult<{ count: number }>> {
  const [guard, lang] = await Promise.all([requireModuleAction("products"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(csvImportSchema, input);
  if (!v.success) return v.result;

  await prisma.product.createMany({
    data: v.data.products.map((item) => ({
      ...emptyToNull(item, OPTIONAL_TEXT),
      workspaceId: workspace.id,
    })),
  });
  revalidatePath("/dashboard/products");
  revalidatePath("/dashboard");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "product.import", summary: String(v.data.products.length) });
  return {
    ok: true,
    message: bn
      ? `${v.data.products.length}টি প্রোডাক্ট ইমপোর্ট হয়েছে`
      : `Imported ${v.data.products.length} product(s) into your catalog`,
    data: { count: v.data.products.length },
  };
}

const postLinksSchema = z.object({
  id: z.string().min(1),
  linkedPostUrls: z.array(z.string().trim().min(1).max(500)).max(20),
});

export async function updateProductPostLinksAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("products"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(postLinksSchema, input);
  if (!v.success) return v.result;

  const unique = Array.from(new Set(v.data.linkedPostUrls.map((u) => u.trim()).filter(Boolean)));
  const updated = await prisma.product.updateMany({
    where: { id: v.data.id, workspaceId: workspace.id },
    data: { linkedPostUrls: unique },
  });
  if (updated.count !== 1) return fail(bn ? "পণ্য পাওয়া যায়নি" : "Product not found");

  revalidatePath("/dashboard/products");
  return {
    ok: true,
    message: bn ? "পোস্ট লিংক সেভ হয়েছে" : "Post links saved",
  };
}
