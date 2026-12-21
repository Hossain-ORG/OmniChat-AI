"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { sendWorkspaceTopupReviewedNotification } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { getSuperAdminOrNull, requireModuleAction } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { markOrderClosed, needsReview, notifyPaymentResult, reconcileOrder } from "@/lib/credit-orders";
import { env } from "@/lib/env";
import { rateLimit } from "@/lib/rate-limit";
import { RfcpayError, cancelPayment, createPayment } from "@/lib/rfcpay";
import { getLang } from "@/lib/i18n-server";
import { normalizeBdPhone } from "@/lib/utils";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import {
  makeCreditCheckoutSchema,
  makeCreditPackageSchema,
  makeReviewTopupSchema,
  makeSupportSettingsSchema,
} from "@/lib/validations/billing";
import { idSchema } from "@/lib/validations/common";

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
  const nameEn = v.data.nameEn || null;

  if (id) {
    await prisma.creditPackage.update({
      where: { id },
      data: { name, nameEn, amountBdt, credits, isActive, sortOrder },
    });
  } else {
    await prisma.creditPackage.create({
      data: { name, nameEn, amountBdt, credits, isActive, sortOrder },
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

/**
 * Opens an RFC Pay checkout for a credit package (or again for an order that is not paid yet) and
 * returns the page to send the browser to. Nothing is unlocked here: only markOrderPaid adds credits.
 */
export async function startCreditCheckoutAction(input: unknown): Promise<ActionResult<{ checkoutUrl: string }>> {
  const [guard, lang] = await Promise.all([requireModuleAction("billing"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";

  const v = validate(makeCreditCheckoutSchema(lang), input);
  if (!v.success) return v.result;
  const { packageId, orderId, theme } = v.data;
  if (!env.rfcpayEnabled) {
    return fail(bn ? "অনলাইন পেমেন্ট এখনো চালু করা হয়নি। সাপোর্টে যোগাযোগ করুন।" : "Online payment is not set up yet. Please contact support.");
  }

  const limit = await rateLimit(`rfcpay-create:${workspace.id}`, 15, 10 * 60_000);
  if (!limit.allowed) {
    return fail(bn ? "অনেকবার চেষ্টা হয়েছে। কয়েক মিনিট পর আবার চেষ্টা করুন।" : "Too many attempts. Please try again in a few minutes.");
  }

  const pkg = await prisma.creditPackage.findFirst({ where: { id: packageId, isActive: true } });
  if (!pkg) {
    return fail(bn ? "সিলেক্ট করা প্যাকেজটি পাওয়া যায়নি বা নিষ্ক্রিয়" : "Selected package is unavailable");
  }
  const price = { packageId: pkg.id, amountBdt: pkg.amountBdt, credits: pkg.credits };
  const alreadyPaid = () => fail(bn ? "এই অর্ডারের পেমেন্ট আগেই হয়ে গেছে" : "This order is already paid");

  let order;
  if (orderId) {
    order = await prisma.creditOrder.findFirst({ where: { id: orderId, workspaceId: workspace.id } });
    if (!order) return fail(bn ? "অর্ডারটি পাওয়া যায়নি" : "Order not found");
    if (order.status !== "PAID" && order.paymentIds.length > 0) {
      // The first payment may have gone through with its webhook still on the way: never charge twice.
      const results = await reconcileOrder(order);
      for (const r of results) after(() => notifyPaymentResult(r));
      if (results.length > 0) order = await prisma.creditOrder.findUniqueOrThrow({ where: { id: order.id } });
    }
    if (order.status === "PAID") return alreadyPaid();
    if (needsReview(order)) {
      return fail(
        bn
          ? "এই অর্ডারের একটি পেমেন্ট যাচাই চলছে। আবার টাকা না পাঠিয়ে সাপোর্টে যোগাযোগ করুন।"
          : "A payment for this order is being checked. Please don't pay again; contact support.",
      );
    }
    if (order.packageId !== pkg.id || order.amountBdt !== pkg.amountBdt || order.credits !== pkg.credits) {
      return fail(bn ? "প্যাকেজটি বদলে গেছে। নতুন করে ক্রেডিট কিনুন।" : "This package has changed. Please start a new purchase.");
    }
  } else {
    // An order whose checkout never opened (gateway was asleep, retry button) is used again.
    order =
      (await prisma.creditOrder.findFirst({
        where: { ...price, workspaceId: workspace.id, userId: user.id, status: "PENDING", paymentIds: { isEmpty: true } },
        orderBy: { createdAt: "desc" },
      })) ??
      (await prisma.creditOrder.create({
        data: { ...price, packageName: pkg.name, workspaceId: workspace.id, userId: user.id },
      }));
  }

  let payment;
  try {
    payment = await createPayment({
      orderId: order.id,
      amount: order.amountBdt,
      // Method and number are chosen by the customer on the RFC Pay checkout page.
      customerName: user.name.trim().slice(0, 100) || undefined,
      returnUrl: `${env.appUrl}/dashboard/topup/result`,
      theme,
      lang,
    });
  } catch (error) {
    console.error("[rfcpay] create failed:", error instanceof Error ? error.message : error);
    const kind = error instanceof RfcpayError ? error.kind : "unavailable";
    if (kind === "config") {
      return fail(bn ? "পেমেন্ট সিস্টেমে সমস্যা হয়েছে। সাপোর্টে যোগাযোগ করুন।" : "The payment system has a problem. Please contact support.");
    }
    if (kind === "invalid") {
      return fail(bn ? "পেমেন্ট শুরু করা যায়নি। আবার চেষ্টা করুন বা সাপোর্টে যোগাযোগ করুন।" : "The payment could not be started. Please try again or contact support.");
    }
    return fail(
      bn
        ? "পেমেন্ট সার্ভারে সংযোগ করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।"
        : "Couldn't reach the payment server. Please try again in a moment.",
    );
  }

  if (!order.paymentIds.includes(payment.paymentId)) {
    order = await prisma.creditOrder.update({
      where: { id: order.id },
      data: { paymentIds: { push: payment.paymentId } },
    });
    if (order.status === "PAID") return alreadyPaid();
  }
  // A new session is open again on an expired or cancelled order.
  await prisma.creditOrder.updateMany({
    where: { id: order.id, status: { in: ["EXPIRED", "CANCELLED"] } },
    data: { status: "PENDING" },
  });
  revalidatePath("/dashboard/topup");
  return { ok: true, data: { checkoutUrl: payment.checkoutUrl } };
}

/** "Check again" on an unfinished payment: asks RFC Pay about its sessions and adds the credits if one was paid. */
export async function checkCreditOrderAction(idInput: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("billing", { view: true }), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace } = guard.ctx;
  const bn = lang === "bn";

  const parsed = idSchema.safeParse(idInput);
  if (!parsed.success) return fail(bn ? "সঠিক অর্ডার আইডি নয়" : "Invalid order ID");
  const order = await prisma.creditOrder.findFirst({ where: { id: parsed.data, workspaceId: workspace.id } });
  if (!order) return fail(bn ? "অর্ডারটি পাওয়া যায়নি" : "Order not found");

  if (order.status !== "PAID" && order.paymentIds.length > 0) {
    const limit = await rateLimit(`rfcpay-status:${workspace.id}`, 40, 60_000, { local: true });
    if (!limit.allowed) {
      return fail(bn ? "অনেকবার চেষ্টা হয়েছে। এক মিনিট পর আবার চেষ্টা করুন।" : "Too many checks. Please try again in a minute.");
    }
    const results = await reconcileOrder(order);
    for (const r of results) after(() => notifyPaymentResult(r));
  }

  const now = await prisma.creditOrder.findUniqueOrThrow({ where: { id: order.id } });
  revalidatePath("/dashboard/topup");
  revalidatePath("/dashboard", "layout");
  if (now.status === "PAID") {
    return { ok: true, message: bn ? "পেমেন্ট পাওয়া গেছে, ক্রেডিট যোগ হয়েছে" : "Payment found: the credits were added" };
  }
  if (needsReview(now)) {
    return {
      ok: true,
      message: bn ? "টাকা এসেছে কিন্তু যাচাই চলছে। আবার টাকা পাঠাবেন না।" : "Money arrived and is being checked. Please don't pay again.",
    };
  }
  return {
    ok: true,
    message:
      now.status === "PENDING"
        ? bn
          ? "এখনো কোনো পেমেন্ট আসেনি"
          : "No payment has arrived yet"
        : bn
          ? "এই পেমেন্টটি সম্পন্ন হয়নি, কোনো টাকা কাটা হয়নি"
          : "This payment wasn't completed; no money was taken",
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

/** Cancels the open RFC Pay checkout of an unpaid order, so a late payment can't surprise the customer. */
export async function cancelCreditOrderAction(idInput: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("billing"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";

  const parsed = idSchema.safeParse(idInput);
  if (!parsed.success) return fail(bn ? "সঠিক অর্ডার আইডি নয়" : "Invalid order ID");
  const order = await prisma.creditOrder.findFirst({ where: { id: parsed.data, workspaceId: workspace.id } });
  if (!order) return fail(bn ? "অর্ডারটি পাওয়া যায়নি" : "Order not found");
  const paymentId = order.paymentIds.at(-1);
  if (order.status !== "PENDING" || !paymentId || needsReview(order)) {
    return fail(bn ? "এই পেমেন্টটি আর বাতিল করা যাবে না" : "This payment can no longer be cancelled");
  }

  let outcome;
  try {
    outcome = await cancelPayment(paymentId);
  } catch (error) {
    console.error("[rfcpay] cancel failed:", error instanceof Error ? error.message : error);
    return fail(bn ? "পেমেন্ট সার্ভারে সংযোগ করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।" : "Couldn't reach the payment server. Please try again in a moment.");
  }

  revalidatePath("/dashboard/topup");
  if (outcome === "paid") {
    const results = await reconcileOrder(order);
    for (const r of results) after(() => notifyPaymentResult(r));
    revalidatePath("/dashboard", "layout");
    return {
      ok: true,
      message: bn ? "এই পেমেন্টটি আসলে হয়ে গেছে, তাই বাতিল হয়নি" : "This payment was actually completed, so it wasn't cancelled",
    };
  }
  await markOrderClosed(order.id, paymentId, "cancelled");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "billing.cancel", summary: order.packageName });
  return { ok: true, message: bn ? "পেমেন্ট বাতিল করা হয়েছে" : "Payment cancelled" };
}
