"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireWorkspace } from "@/lib/auth";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { emptyToNull } from "@/lib/validations/common";
import { settingsSchema } from "@/lib/validations/settings";

export async function updateSettingsAction(input: unknown): Promise<ActionResult> {
  const { workspace } = await requireWorkspace();
  const v = validate(settingsSchema, input);
  if (!v.success) return v.result;

  try {
    await prisma.workspace.update({
      where: { id: workspace.id },
      data: emptyToNull(v.data, [
        "businessDescription",
        "paymentPolicy",
        "returnPolicy",
        "supportPhone",
        "fallbackMessage",
        "aiInstructions",
        "commentReplyTemplate",
      ] as const),
    });
  } catch (error) {
    console.error("[settings] Failed to update workspace settings:", error);
    return fail(error instanceof Error ? error.message : "Could not save settings. Please try again.");
  }
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Business settings saved" };
}
