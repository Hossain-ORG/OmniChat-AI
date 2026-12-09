"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { updateOrderStatus } from "@/lib/orders";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { updateOrderStatusSchema } from "@/lib/validations/order";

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
