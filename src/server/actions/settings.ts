"use server";

import { quietHoursData } from "@/lib/quiet-hours";
import { timeToMinutes } from "@/lib/schedule";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireModuleAction } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { deleteCloudinaryImageByUrl } from "@/lib/cloudinary";
import { getLang } from "@/lib/i18n-server";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { normalizeBdPhone } from "@/lib/utils";
import { emptyToNull } from "@/lib/validations/common";
import { offerEndFromDateInput } from "@/lib/delivery";
import { getSettingsSchema } from "@/lib/validations/settings";
import { isOwnerRole } from "@/lib/permissions";

export async function updateSettingsAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("settings"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, membership, role, user } = guard.ctx;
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
      "productCardButtonText",
      "serviceCardButtonText",
      "offHoursMessage",
    ] as const);

    if (cleaned.supportPhone) {
      cleaned.supportPhone = normalizeBdPhone(cleaned.supportPhone) ?? cleaned.supportPhone;
    }

    // Notification mutes belong to the member, not the workspace. The business type is OWNER only.
    const {
      mutedNotifications,
      businessType,
      quietHoursEnabled,
      quietHoursStart,
      quietHoursEnd,
      aiHoursStart,
      aiHoursEnd,
      dailyCreditLimit,
      ...workspaceData
    } = cleaned;
    await prisma.$transaction([
      prisma.workspace.update({
        where: { id: workspace.id },
        data: {
          ...workspaceData,
          ...(isOwnerRole(role) ? { businessType } : {}),
          deliveryDiscountEndsAt: offerEndFromDateInput(v.data.deliveryDiscountEndsAt),
          aiHoursStart: timeToMinutes(aiHoursStart) ?? 540,
          aiHoursEnd: timeToMinutes(aiHoursEnd) ?? 1320,
          dailyCreditLimit: dailyCreditLimit > 0 ? dailyCreditLimit : null,
        },
      }),
      prisma.membership.update({
        where: { id: membership.id },
        data: { mutedNotifications, ...quietHoursData({ quietHoursEnabled, quietHoursStart, quietHoursEnd }) },
      }),
    ]);

    if (workspace.logoUrl && workspace.logoUrl !== cleaned.logoUrl) {
      await deleteCloudinaryImageByUrl(workspace.logoUrl);
    }
  } catch (error) {
    console.error("[settings] Failed to update workspace settings:", error);
    return fail(error instanceof Error ? error.message : bn ? "সেটিংস সেভ করা যায়নি। আবার চেষ্টা করুন।" : "Could not save settings. Please try again.");
  }
  revalidatePath("/dashboard", "layout");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "settings.update", summary: v.data.name });
  return { ok: true, message: bn ? "বিজনেস সেটিংস সেভ হয়েছে" : "Business settings saved" };
}
