"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireWorkspace } from "@/lib/auth";
import { validate, type ActionResult } from "@/lib/action-result";
import { emptyToNull } from "@/lib/validations/common";
import { settingsSchema } from "@/lib/validations/settings";

export async function updateSettingsAction(input: unknown): Promise<ActionResult> {
  const { workspace } = await requireWorkspace();
  const v = validate(settingsSchema, input);
  if (!v.success) return v.result;

  await prisma.workspace.update({
    where: { id: workspace.id },
    data: emptyToNull(v.data, ["businessDescription", "paymentPolicy", "returnPolicy", "aiInstructions", "commentReplyTemplate"] as const),
  });
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Business settings saved" };
}
