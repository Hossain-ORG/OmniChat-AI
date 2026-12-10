"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireWorkspace } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { deleteCloudinaryImageByUrl } from "@/lib/cloudinary";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { emptyToNull } from "@/lib/validations/common";
import { csvImportSchema, productIdSchema, productSchema, productToggleSchema, productUpdateSchema } from "@/lib/validations/product";

const OPTIONAL_TEXT = ["category", "description", "imageUrl", "variants"] as const;

export async function createProductAction(input: unknown): Promise<ActionResult> {
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const v = validate(productSchema, input);
  if (!v.success) return v.result;

  await prisma.product.create({ data: { ...emptyToNull(v.data, OPTIONAL_TEXT), workspaceId: workspace.id } });
  revalidatePath("/dashboard/products");
  return { ok: true, message: bn ? `“${v.data.title}” প্রোডাক্ট লিস্টে যোগ হয়েছে` : `“${v.data.title}” added to your catalog` };
}

export async function updateProductAction(input: unknown): Promise<ActionResult> {
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const v = validate(productUpdateSchema, input);
  if (!v.success) return v.result;
  const { id, ...data } = v.data;

  const existing = await prisma.product.findFirst({
    where: { id, workspaceId: workspace.id },
    select: { imageUrl: true },
  });
  if (!existing) return fail(bn ? "প্রোডাক্ট পাওয়া যায়নি" : "Product not found");

  const cleaned = emptyToNull(data, OPTIONAL_TEXT);
  await prisma.product.updateMany({ where: { id, workspaceId: workspace.id }, data: cleaned });

  if (existing.imageUrl && existing.imageUrl !== cleaned.imageUrl) {
    await deleteCloudinaryImageByUrl(existing.imageUrl);
  }

  revalidatePath("/dashboard/products");
  return { ok: true, message: bn ? "প্রোডাক্ট আপডেট হয়েছে" : "Product updated" };
}

export async function setProductActiveAction(input: unknown): Promise<ActionResult> {
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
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
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const v = validate(productIdSchema, input);
  if (!v.success) return v.result;

  const existing = await prisma.product.findFirst({
    where: { id: v.data.id, workspaceId: workspace.id },
    select: { imageUrl: true },
  });
  if (!existing) return fail(bn ? "প্রোডাক্ট পাওয়া যায়নি" : "Product not found");

  // Order items keep a title/price snapshot; their productId becomes NULL.
  await prisma.product.deleteMany({ where: { id: v.data.id, workspaceId: workspace.id } });
  if (existing.imageUrl) {
    await deleteCloudinaryImageByUrl(existing.imageUrl);
  }
  revalidatePath("/dashboard/products");
  return { ok: true, message: bn ? "প্রোডাক্ট মুছে ফেলা হয়েছে" : "Product deleted" };
}

export async function importProductsCsvAction(input: unknown): Promise<ActionResult<{ count: number }>> {
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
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
  return {
    ok: true,
    message: bn
      ? `${v.data.products.length}টি প্রোডাক্ট ইমপোর্ট হয়েছে`
      : `Imported ${v.data.products.length} product(s) into your catalog`,
    data: { count: v.data.products.length },
  };
}
