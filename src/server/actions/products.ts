"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireWorkspace } from "@/lib/auth";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { emptyToNull } from "@/lib/validations/common";
import { csvImportSchema, productIdSchema, productSchema, productToggleSchema, productUpdateSchema } from "@/lib/validations/product";

const OPTIONAL_TEXT = ["description", "imageUrl", "variants"] as const;

export async function createProductAction(input: unknown): Promise<ActionResult> {
  const { workspace } = await requireWorkspace();
  const v = validate(productSchema, input);
  if (!v.success) return v.result;

  await prisma.product.create({ data: { ...emptyToNull(v.data, OPTIONAL_TEXT), workspaceId: workspace.id } });
  revalidatePath("/dashboard/products");
  return { ok: true, message: `“${v.data.title}” added to your catalog` };
}

export async function updateProductAction(input: unknown): Promise<ActionResult> {
  const { workspace } = await requireWorkspace();
  const v = validate(productUpdateSchema, input);
  if (!v.success) return v.result;
  const { id, ...data } = v.data;

  const result = await prisma.product.updateMany({ where: { id, workspaceId: workspace.id }, data: emptyToNull(data, OPTIONAL_TEXT) });
  if (result.count === 0) return fail("Product not found");
  revalidatePath("/dashboard/products");
  return { ok: true, message: "Product updated" };
}

export async function setProductActiveAction(input: unknown): Promise<ActionResult> {
  const { workspace } = await requireWorkspace();
  const v = validate(productToggleSchema, input);
  if (!v.success) return v.result;

  const result = await prisma.product.updateMany({
    where: { id: v.data.id, workspaceId: workspace.id },
    data: { isActive: v.data.isActive },
  });
  if (result.count === 0) return fail("Product not found");
  revalidatePath("/dashboard/products");
  return { ok: true, message: v.data.isActive ? "Product is now visible to the AI" : "Product hidden from the AI" };
}

export async function deleteProductAction(input: unknown): Promise<ActionResult> {
  const { workspace } = await requireWorkspace();
  const v = validate(productIdSchema, input);
  if (!v.success) return v.result;

  // Order items keep a title/price snapshot; their productId becomes NULL.
  const result = await prisma.product.deleteMany({ where: { id: v.data.id, workspaceId: workspace.id } });
  if (result.count === 0) return fail("Product not found");
  revalidatePath("/dashboard/products");
  return { ok: true, message: "Product deleted" };
}

export async function importProductsCsvAction(input: unknown): Promise<ActionResult<{ count: number }>> {
  const { workspace } = await requireWorkspace();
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
    message: `Imported ${v.data.products.length} product(s) into your catalog`,
    data: { count: v.data.products.length },
  };
}
