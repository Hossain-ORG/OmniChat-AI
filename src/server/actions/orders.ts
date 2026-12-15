"use server";

import { revalidatePath } from "next/cache";
import { requireModuleAction } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activity";
import { formatOrderCode } from "@/lib/utils";
import { getLang } from "@/lib/i18n-server";
import { createManualOrder, editOrder, updateOrderStatus } from "@/lib/orders";
import { idSchema } from "@/lib/validations/common";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { getCreateManualOrderSchema, updateOrderStatusSchema } from "@/lib/validations/order";

/** Remember which team member last changed the order (shown on the order). */
async function stampOrderActor(workspaceId: string, orderId: string, userId: string): Promise<void> {
  await prisma.order.updateMany({ where: { id: orderId, workspaceId }, data: { actorUserId: userId } });
}

export async function updateOrderStatusAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("orders"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(updateOrderStatusSchema, input);
  if (!v.success) return v.result;
  try {
    await updateOrderStatus(workspace.id, v.data.orderId, v.data.status);
    await stampOrderActor(workspace.id, v.data.orderId, user.id);
    const o = await prisma.order.findFirst({ where: { id: v.data.orderId, workspaceId: workspace.id }, select: { orderNumber: true, createdAt: true } });
    await logActivity({
      workspaceId: workspace.id,
      actorUserId: user.id,
      action: "order.status",
      summary: `${o ? formatOrderCode(o.orderNumber, o.createdAt) : ""} → ${v.data.status}`,
      targetType: "order",
      targetId: v.data.orderId,
    });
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
  const [guard, lang] = await Promise.all([requireModuleAction("orders"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(getCreateManualOrderSchema(lang), input);
  if (!v.success) return v.result;
  try {
    const created = await createManualOrder(workspace, v.data);
    await stampOrderActor(workspace.id, created.orderId, user.id);
    await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "order.create", summary: created.orderCode, targetType: "order", targetId: created.orderId });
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
  const [guard, lang] = await Promise.all([requireModuleAction("orders"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const id = idSchema.safeParse(orderId);
  if (!id.success) return fail(bn ? "অর্ডার পাওয়া যায়নি" : "Order not found");
  const v = validate(getCreateManualOrderSchema(lang), input);
  if (!v.success) return v.result;
  try {
    const edited = await editOrder(workspace, id.data, v.data);
    await stampOrderActor(workspace.id, id.data, user.id);
    await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "order.edit", summary: edited.orderCode, targetType: "order", targetId: id.data });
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
