"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { createManualOrder, editOrder, updateOrderStatus } from "@/lib/orders";
import { idSchema } from "@/lib/validations/common";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { getCreateManualOrderSchema, updateOrderStatusSchema } from "@/lib/validations/order";

export async function updateOrderStatusAction(input: unknown): Promise<ActionResult> {
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const v = validate(updateOrderStatusSchema, input);
  if (!v.success) return v.result;
  try {
    await updateOrderStatus(workspace.id, v.data.orderId, v.data.status);
  } catch (error) {
    return fail(error instanceof Error ? error.message : bn ? "অর্ডার আপডেট করা যায়নি" : "Could not update order");
  }
  revalidatePath("/dashboard/orders");
  revalidatePath("/dashboard/inbox");
  revalidatePath("/dashboard");
  const statusBn: Record<string, string> = {
    PENDING: "পেন্ডিং",
    CONFIRMED: "কনফার্মড",
    SHIPPED: "শিপড",
    DELIVERED: "ডেলিভার্ড",
    CANCELLED: "বাতিল",
  };
  return {
    ok: true,
    message: bn
      ? `অর্ডার ${statusBn[v.data.status] ?? v.data.status} হিসেবে আপডেট হয়েছে`
      : `Order marked ${v.data.status.toLowerCase()}`,
  };
}

export async function createManualOrderAction(input: unknown): Promise<ActionResult> {
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const v = validate(getCreateManualOrderSchema(lang), input);
  if (!v.success) return v.result;
  try {
    const created = await createManualOrder(workspace, v.data);
    revalidatePath("/dashboard/orders");
    revalidatePath("/dashboard/products");
    revalidatePath("/dashboard");
    return {
      ok: true,
      message: bn ? `অর্ডার ${created.orderCode} তৈরি হয়েছে` : `Order ${created.orderCode} created`,
    };
  } catch (error) {
    return fail(error instanceof Error ? error.message : bn ? "অর্ডার তৈরি করা যায়নি" : "Could not create order");
  }
}

export async function editOrderAction(orderId: unknown, input: unknown): Promise<ActionResult> {
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const id = idSchema.safeParse(orderId);
  if (!id.success) return fail(bn ? "অর্ডার পাওয়া যায়নি" : "Order not found");
  const v = validate(getCreateManualOrderSchema(lang), input);
  if (!v.success) return v.result;
  try {
    const edited = await editOrder(workspace, id.data, v.data);
    revalidatePath("/dashboard/orders");
    revalidatePath("/dashboard/products");
    revalidatePath("/dashboard/inbox");
    revalidatePath("/dashboard");
    return {
      ok: true,
      message: bn ? `অর্ডার ${edited.orderCode} আপডেট হয়েছে` : `Order ${edited.orderCode} updated`,
    };
  } catch (error) {
    return fail(error instanceof Error ? error.message : bn ? "অর্ডার আপডেট করা যায়নি" : "Could not update order");
  }
}
