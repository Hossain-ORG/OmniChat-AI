"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSuperAdminOrNull } from "@/lib/auth";
import { adminAdjustCredits, CreditAdjustmentError } from "@/lib/credits";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { creditAdjustmentSchema, workspaceStatusSchema } from "@/lib/validations/admin";

const FORBIDDEN = "You don't have permission to do that.";

export async function adjustCreditsAction(input: unknown): Promise<ActionResult> {
  const admin = await getSuperAdminOrNull();
  if (!admin) return fail(FORBIDDEN);
  const v = validate(creditAdjustmentSchema, input);
  if (!v.success) return v.result;

  try {
    const balance = await adminAdjustCredits({ ...v.data, actorUserId: admin.id });
    revalidatePath("/admin", "layout");
    const verb = v.data.direction === "GRANT" ? "Granted" : "Deducted";
    return {
      ok: true,
      message: `${verb} ${v.data.amount} ${v.data.bucket.toLowerCase()} credits · balance now ${balance.freeCredits + balance.paidCredits}`,
    };
  } catch (error) {
    if (error instanceof CreditAdjustmentError) {
      return { ok: false, message: error.message, fieldErrors: { amount: [error.message] } };
    }
    throw error;
  }
}

export async function setWorkspaceStatusAction(input: unknown): Promise<ActionResult> {
  const admin = await getSuperAdminOrNull();
  if (!admin) return fail(FORBIDDEN);
  const v = validate(workspaceStatusSchema, input);
  if (!v.success) return v.result;
  const { workspaceId, status, reason } = v.data;

  const workspace = await prisma.workspace.findUnique({ where: { id: workspaceId }, select: { name: true } });
  if (!workspace) return fail("Workspace not found");

  await prisma.workspace.update({
    where: { id: workspaceId },
    data:
      status === "SUSPENDED"
        ? { status, suspendedReason: reason, suspendedAt: new Date() }
        : { status, suspendedReason: null, suspendedAt: null },
  });
  console.info(`[admin] ${admin.email} set workspace ${workspaceId} → ${status}${reason ? ` (${reason})` : ""}`);
  revalidatePath("/admin", "layout");
  return { ok: true, message: `${workspace.name} ${status === "SUSPENDED" ? "suspended" : "re-activated"}` };
}
