"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/auth";
import { updateOrderStatus } from "@/lib/orders";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { updateOrderStatusSchema } from "@/lib/validations/order";

export async function updateOrderStatusAction(input: unknown): Promise<ActionResult> {
  const { workspace } = await requireWorkspace();
  const v = validate(updateOrderStatusSchema, input);
  if (!v.success) return v.result;
  try {
    await updateOrderStatus(workspace.id, v.data.orderId, v.data.status);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Could not update order");
  }
  revalidatePath("/dashboard/orders");
  revalidatePath("/dashboard/inbox");
  revalidatePath("/dashboard");
  return { ok: true, message: `Order marked ${v.data.status.toLowerCase()}` };
}
