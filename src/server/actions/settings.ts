"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireWorkspace } from "@/lib/auth";
import { deleteCloudinaryImageByUrl } from "@/lib/cloudinary";
import { getLang } from "@/lib/i18n-server";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { normalizeBdPhone } from "@/lib/utils";
import { emptyToNull } from "@/lib/validations/common";
import { offerEndFromDateInput } from "@/lib/delivery";
import { getSettingsSchema } from "@/lib/validations/settings";

export async function updateSettingsAction(input: unknown): Promise<ActionResult> {
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const v = validate(getSettingsSchema(lang), input);
  if (!v.success) return v.result;

  try {
    const cleaned = emptyToNull(v.data, [
      "logoUrl",
      "businessDescription",
      "serviceMode",
      "serviceArea",
      "serviceHours",
      "paymentPolicy",
      "returnPolicy",
      "supportPhone",
      "fallbackMessage",
      "aiInstructions",
      "deliveryOfferTitle",
      "commentReplyTemplate",
      "orderChangeHandoffMessage",
    ] as const);

    if (cleaned.supportPhone) {
      cleaned.supportPhone = normalizeBdPhone(cleaned.supportPhone) ?? cleaned.supportPhone;
    }

    await prisma.workspace.update({
      where: { id: workspace.id },
      data: { ...cleaned, deliveryDiscountEndsAt: offerEndFromDateInput(v.data.deliveryDiscountEndsAt) },
    });

    if (workspace.logoUrl && workspace.logoUrl !== cleaned.logoUrl) {
      await deleteCloudinaryImageByUrl(workspace.logoUrl);
    }
  } catch (error) {
    console.error("[settings] Failed to update workspace settings:", error);
    return fail(error instanceof Error ? error.message : bn ? "সেটিংস সেভ করা যায়নি। আবার চেষ্টা করুন।" : "Could not save settings. Please try again.");
  }
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: bn ? "বিজনেস সেটিংস সেভ হয়েছে" : "Business settings saved" };
}
