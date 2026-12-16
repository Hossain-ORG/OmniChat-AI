"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { sendWorkspaceTopupReviewedNotification } from "@/lib/notifications";
import { sendAdminAlertNotification } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { getSuperAdminOrNull, requireModuleAction } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { getLang } from "@/lib/i18n-server";
import { normalizeBdPhone } from "@/lib/utils";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import {
  makeBillingSettingsSchema,
  makeCreditPackageSchema,
  makeReviewTopupSchema,
  makeSupportSettingsSchema,
  makeTopupRequestSchema,
} from "@/lib/validations/billing";
import { idSchema } from "@/lib/validations/common";

export async function saveBillingSettingsAction(input: unknown): Promise<ActionResult> {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  if (!admin) return fail(bn ? "আপনার এই কাজের অনুমতি নেই" : "You don't have permission to do that.");

  const v = validate(makeBillingSettingsSchema(lang), input);
  if (!v.success) return v.result;

  const normalized = normalizeBdPhone(v.data.bkashNumber);
  if (!normalized) return fail(bn ? "সঠিক বাংলাদেশি বিকাশ নম্বর দিন" : "Invalid Bangladeshi bKash number");

  await prisma.platformBillingSetting.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      bkashNumber: normalized,
      bkashNote: v.data.bkashNote || null,
    },
    update: {
      bkashNumber: normalized,
      bkashNote: v.data.bkashNote || null,
    },
  });

  revalidatePath("/admin/billing");
  revalidatePath("/dashboard/credits");
  revalidatePath("/dashboard/topup");
  return {
    ok: true,
    message: bn ? "বিকাশ পেমেন্ট নম্বর সেভ হয়েছে" : "bKash payment number saved",
  };
}

export async function saveSupportSettingsAction(input: unknown): Promise<ActionResult> {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  if (!admin) return fail(bn ? "আপনার এই কাজের অনুমতি নেই" : "You don't have permission to do that.");

  const v = validate(makeSupportSettingsSchema(lang), input);
  if (!v.success) return v.result;

  const supportPhone = v.data.supportPhone ? normalizeBdPhone(v.data.supportPhone) : null;
  const whatsappNumber = v.data.whatsappNumber ? normalizeBdPhone(v.data.whatsappNumber) : null;
  const telegramHandle = v.data.telegramHandle ? v.data.telegramHandle.replace(/^@/, "") : null;
  const supportEmail = v.data.supportEmail || null;
  const facebookUrl = v.data.facebookUrl || null;
  const youtubeUrl = v.data.youtubeUrl || null;
  const supportNote = v.data.supportNote || null;
  const supportAiPrompt = v.data.supportAiPrompt || null;
  const announcementText = v.data.announcementText || null;
  const announcementActive = v.data.announcementActive;
  const parsedBudget = v.data.aiBudgetUsd ? Number(v.data.aiBudgetUsd) : null;
  const aiBudgetUsd = parsedBudget !== null && Number.isFinite(parsedBudget) ? parsedBudget : null;

  await prisma.platformBillingSetting.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      supportPhone,
      whatsappNumber,
      telegramHandle,
      supportEmail,
      facebookUrl,
      youtubeUrl,
      supportNote,
      supportAiPrompt,
      announcementText,
      announcementActive,
      aiBudgetUsd,
    },
    update: {
      supportPhone,
      whatsappNumber,
      telegramHandle,
      supportEmail,
      facebookUrl,
      youtubeUrl,
      supportNote,
      supportAiPrompt,
      announcementText,
      announcementActive,
      aiBudgetUsd,
    },
  });

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/settings");
  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard/credits");
  revalidatePath("/dashboard/topup");
  return {
    ok: true,
    message: bn ? "সাপোর্ট ও যোগাযোগের তথ্য সেভ হয়েছে" : "Support contact settings saved",
  };
}

export async function upsertCreditPackageAction(input: unknown): Promise<ActionResult> {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  if (!admin) return fail(bn ? "আপনার এই কাজের অনুমতি নেই" : "You don't have permission to do that.");

  const v = validate(makeCreditPackageSchema(lang), input);
  if (!v.success) return v.result;
  const { id, name, amountBdt, credits, isActive, sortOrder } = v.data;

  if (id) {
    await prisma.creditPackage.update({
      where: { id },
      data: { name, amountBdt, credits, isActive, sortOrder },
    });
  } else {
    await prisma.creditPackage.create({
      data: { name, amountBdt, credits, isActive, sortOrder },
    });
  }

  revalidatePath("/admin/billing");
  revalidatePath("/dashboard/credits");
  revalidatePath("/dashboard/topup");
  return {
    ok: true,
    message: id
      ? bn
        ? "ক্রেডিট প্যাকেজ আপডেট হয়েছে"
        : "Credit package updated"
      : bn
        ? "নতুন ক্রেডিট প্যাকেজ যোগ হয়েছে"
        : "Credit package created",
  };
}

export async function deleteCreditPackageAction(idInput: unknown): Promise<ActionResult> {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  if (!admin) return fail(bn ? "আপনার এই কাজের অনুমতি নেই" : "You don't have permission to do that.");

  const parsed = idSchema.safeParse(idInput);
  if (!parsed.success) return fail(bn ? "সঠিক প্যাকেজ আইডি নয়" : "Invalid package ID");

  await prisma.creditPackage.delete({ where: { id: parsed.data } });
  revalidatePath("/admin/billing");
  revalidatePath("/dashboard/credits");
  revalidatePath("/dashboard/topup");
  return {
    ok: true,
    message: bn ? "প্যাকেজ মুছে ফেলা হয়েছে" : "Package deleted",
  };
}

export async function submitTopupRequestAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("billing"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";

  const v = validate(makeTopupRequestSchema(lang), input);
  if (!v.success) return v.result;

  const trxId = v.data.transactionId.trim().toUpperCase();
  const normalizedSender = v.data.senderNumber ? normalizeBdPhone(v.data.senderNumber) : null;
  if (v.data.senderNumber && !normalizedSender) {
    return fail(bn ? "সঠিক বাংলাদেশি মোবাইল নম্বর দিন" : "Invalid Bangladeshi phone number");
  }

  const [setting, pkg, existing] = await Promise.all([
    prisma.platformBillingSetting.findUnique({ where: { id: "default" } }),
    prisma.creditPackage.findFirst({ where: { id: v.data.packageId, isActive: true } }),
    prisma.creditTopupRequest.findFirst({
      where: {
        transactionId: trxId,
        status: { in: ["PENDING", "APPROVED"] },
      },
      select: { id: true },
    }),
  ]);

  if (!setting?.bkashNumber) {
    return fail(bn ? "বিকাশ পেমেন্ট নম্বর এখনো সেট করা হয়নি" : "bKash payment number is not configured yet");
  }
  if (!pkg) {
    return fail(bn ? "সিলেক্ট করা প্যাকেজটি পাওয়া যায়নি বা নিষ্ক্রিয়" : "Selected package is unavailable");
  }
  if (existing) {
    return {
      ok: false,
      message: bn
        ? "এই Transaction ID (TrxID) দিয়ে আগেই রিকোয়েস্ট করা হয়েছে"
        : "This Transaction ID (TrxID) has already been submitted",
      fieldErrors: {
        transactionId: [
          bn ? "এই Transaction ID আগেই ব্যবহার করা হয়েছে" : "Duplicate Transaction ID",
        ],
      },
    };
  }

  await prisma.creditTopupRequest.create({
    data: {
      workspaceId: workspace.id,
      userId: user.id,
      packageId: pkg.id,
      packageName: pkg.name,
      amountBdt: pkg.amountBdt,
      credits: pkg.credits,
      senderNumber: normalizedSender,
      transactionId: trxId,
      status: "PENDING",
    },
  });

  after(() => sendAdminAlertNotification({ type: "topup" }));

  revalidatePath("/dashboard/credits");
  revalidatePath("/dashboard/topup");
  revalidatePath("/admin/topups");
  revalidatePath("/admin/billing");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "billing.topup", summary: `${pkg.name} · ${pkg.amountBdt} BDT` });
  return {
    ok: true,
    message: bn
      ? "টপ-আপ রিকোয়েস্ট পাঠানো হয়েছে — অ্যাডমিন যাচাই করে অ্যাপ্রুভ করবেন"
      : "Top-up request submitted — pending admin verification",
  };
}

export async function reviewTopupRequestAction(input: unknown): Promise<ActionResult> {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  if (!admin) return fail(bn ? "আপনার এই কাজের অনুমতি নেই" : "You don't have permission to do that.");

  const v = validate(makeReviewTopupSchema(lang), input);
  if (!v.success) return v.result;

  const { requestId, decision, adminNote } = v.data;

  const outcome = await prisma.$transaction(async (tx) => {
    const req = await tx.creditTopupRequest.findUnique({
      where: { id: requestId },
      select: {
        id: true,
        workspaceId: true,
        credits: true,
        amountBdt: true,
        packageName: true,
        transactionId: true,
        status: true,
      },
    });
    if (!req) return { error: bn ? "রিকোয়েস্ট পাওয়া যায়নি" : "Request not found" };
    if (req.status !== "PENDING") {
      return { error: bn ? "এই রিকোয়েস্টটি আগেই রিভিউ করা হয়েছে" : "This request has already been reviewed" };
    }

    if (decision === "APPROVED") {
      // A purged business can't use credits: reject the request (and refund the payment outside the app).
      const ws = await tx.workspace.findUnique({ where: { id: req.workspaceId }, select: { deletedAt: true } });
      if (ws?.deletedAt) {
        return {
          error: bn
            ? "এই ব্যবসাটি মুছে ফেলা হয়েছে, তাই ক্রেডিট দেওয়া যাবে না। রিকোয়েস্টটি রিজেক্ট করে টাকা ফেরত দিন।"
            : "This business was deleted, so credits can't be added. Reject the request and refund the payment.",
        };
      }
      // The submit-time duplicate check can race; never pay out the same bKash TrxID twice.
      const alreadyPaid = await tx.creditTopupRequest.findFirst({
        where: { transactionId: req.transactionId, status: "APPROVED", id: { not: req.id } },
        select: { id: true },
      });
      if (alreadyPaid) {
        return {
          error: bn
            ? "এই TrxID দিয়ে আগেই একটি রিকোয়েস্ট অ্যাপ্রুভ করা হয়েছে"
            : "Another request with this TrxID is already approved",
        };
      }
    }

    const updated = await tx.creditTopupRequest.updateMany({
      where: { id: req.id, status: "PENDING" },
      data: {
        status: decision,
        adminNote: adminNote || null,
        reviewedById: admin.id,
        reviewedAt: new Date(),
        seenByUser: false,
      },
    });
    if (updated.count !== 1) {
      return { error: bn ? "এই রিকোয়েস্টটি আগেই রিভিউ করা হয়েছে" : "This request has already been reviewed" };
    }

    if (decision === "APPROVED") {
      await tx.workspace.update({
        where: { id: req.workspaceId },
        data: { paidCredits: { increment: req.credits }, needsCreditTopUp: false },
      });
      await tx.creditTransaction.create({
        data: {
          workspaceId: req.workspaceId,
          type: "TOPUP",
          bucket: "PAID",
          amount: req.credits,
          actorUserId: admin.id,
          note: `bKash Send Money (${req.amountBdt} BDT) · TrxID ${req.transactionId}`,
        },
      });
    }

    return {
      ok: true,
      credits: req.credits,
      amountBdt: req.amountBdt,
      packageName: req.packageName,
      workspaceId: req.workspaceId,
    };
  });

  if ("error" in outcome) {
    return fail(outcome.error ?? "Failed");
  }

  // Live event for open tabs + Web Push for closed ones; runs after the response is sent.
  after(() =>
    sendWorkspaceTopupReviewedNotification({
      workspaceId: outcome.workspaceId,
      requestId,
      decision,
      credits: outcome.credits,
      amountBdt: outcome.amountBdt,
      packageName: outcome.packageName,
      adminNote: adminNote || null,
    }),
  );

  revalidatePath("/admin", "layout");
  revalidatePath("/admin/topups");
  revalidatePath("/admin/billing");
  revalidatePath("/dashboard/credits");
  revalidatePath("/dashboard/topup");
  return {
    ok: true,
    message:
      decision === "APPROVED"
        ? bn
          ? `পেমেন্ট অ্যাপ্রুভ হয়েছে — ${outcome.credits} ক্রেডিট যোগ করা হয়েছে`
          : `Payment approved — ${outcome.credits} credits added`
        : bn
          ? "পেমেন্ট রিকোয়েস্ট বাতিল করা হয়েছে"
          : "Top-up request rejected",
  };
}

export async function cancelTopupRequestAction(idInput: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("billing"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";

  const parsed = idSchema.safeParse(idInput);
  if (!parsed.success) return fail(bn ? "সঠিক রিকোয়েস্ট আইডি নয়" : "Invalid request ID");

  const deleted = await prisma.creditTopupRequest.deleteMany({
    where: {
      id: parsed.data,
      workspaceId: workspace.id,
      status: "PENDING",
    },
  });

  if (deleted.count !== 1) {
    return fail(
      bn
        ? "রিকোয়েস্টটি ইতিমধ্যে অ্যাপ্রুভ বা রিভিউ হয়ে গেছে, তাই আর বাতিল করা যাবে না"
        : "This request has already been reviewed and can no longer be cancelled",
    );
  }

  revalidatePath("/dashboard/credits");
  revalidatePath("/dashboard/topup");
  revalidatePath("/admin", "layout");
  revalidatePath("/admin/topups");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "billing.cancel", summary: "" });
  return {
    ok: true,
    message: bn ? "টপ-আপ রিকোয়েস্ট বাতিল করা হয়েছে" : "Top-up request cancelled",
  };
}
