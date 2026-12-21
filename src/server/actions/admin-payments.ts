"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSuperAdminOrNull } from "@/lib/auth";
import {
  approveOrderByAdmin,
  markOrderPaid,
  notifyPaymentResult,
  reconcileOrder,
  rejectOrderByAdmin,
  type AdminSettleResult,
} from "@/lib/credit-orders";
import { getLang } from "@/lib/i18n-server";
import { sendWorkspaceTopupReviewedNotification } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { RfcpayError, getPaymentStatus, lookupTransaction, matchPayment, toPaisa, type RfcpayTransaction } from "@/lib/rfcpay";
import { fail, type ActionResult } from "@/lib/action-result";
import { idSchema } from "@/lib/validations/common";

/** Super admin tools for RFC Pay credit orders (/admin/payments): look up, check again, approve or reject by hand. */

function revalidateAll() {
  revalidatePath("/admin/payments");
  revalidatePath("/admin/topups");
  revalidatePath("/admin/finance");
  revalidatePath("/dashboard/topup");
  revalidatePath("/dashboard", "layout");
}

async function guard() {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  return { admin, bn: lang === "bn" };
}

export interface GatewaySession {
  paymentId: string;
  /** null when the gateway could not be reached for this session */
  status: string | null;
  amount: string | null;
  method: string | null;
  trxId: string | null;
  paidAt: string | null;
  flagged: boolean;
  paidHere: boolean;
}

/** What RFC Pay says about each checkout session of the order, newest first. Changes nothing. */
export async function inspectCreditOrderAction(idInput: unknown): Promise<ActionResult<{ sessions: GatewaySession[] }>> {
  const { admin, bn } = await guard();
  if (!admin) return fail(bn ? "আপনার এই কাজের অনুমতি নেই" : "You don't have permission to do that.");
  const id = idSchema.safeParse(idInput);
  if (!id.success) return fail(bn ? "সঠিক অর্ডার আইডি নয়" : "Invalid order ID");
  const order = await prisma.creditOrder.findUnique({ where: { id: id.data } });
  if (!order) return fail(bn ? "অর্ডারটি পাওয়া যায়নি" : "Order not found");

  const ids = [...new Set(order.paymentIds)].reverse().slice(0, 10);
  const answers = await Promise.allSettled(ids.map((p) => getPaymentStatus(p)));
  const sessions = ids.map((paymentId, i): GatewaySession => {
    const a = answers[i];
    const v = a.status === "fulfilled" && a.value.orderId === order.id ? a.value : null;
    return {
      paymentId,
      status: v?.status ?? null,
      amount: v ? String(v.amount) : null,
      method: v?.method ?? null,
      trxId: v?.trxId ?? null,
      paidAt: v?.paidAt ?? null,
      flagged: order.flaggedPaymentIds.includes(paymentId),
      paidHere: order.paidPaymentId === paymentId,
    };
  });
  return { ok: true, data: { sessions } };
}

/** Asks RFC Pay again and adds the credits if a session was paid (a missed webhook). */
export async function adminCheckCreditOrderAction(idInput: unknown): Promise<ActionResult> {
  const { admin, bn } = await guard();
  if (!admin) return fail(bn ? "আপনার এই কাজের অনুমতি নেই" : "You don't have permission to do that.");
  const id = idSchema.safeParse(idInput);
  if (!id.success) return fail(bn ? "সঠিক অর্ডার আইডি নয়" : "Invalid order ID");
  const order = await prisma.creditOrder.findUnique({ where: { id: id.data } });
  if (!order) return fail(bn ? "অর্ডারটি পাওয়া যায়নি" : "Order not found");
  if (order.status === "PAID") return { ok: true, message: bn ? "এই অর্ডারের পেমেন্ট আগেই হয়ে গেছে" : "This order is already paid" };
  if (order.paymentIds.length === 0) return fail(bn ? "এই অর্ডারে কোনো চেকআউট খোলা হয়নি" : "No checkout was opened for this order");

  const results = await reconcileOrder(order);
  for (const r of results) after(() => notifyPaymentResult(r));
  revalidateAll();
  const paid = results.some((r) => r.outcome === "paid");
  const review = results.some((r) => r.outcome === "review");
  return {
    ok: true,
    message: paid
      ? bn
        ? "পেমেন্ট পাওয়া গেছে, ক্রেডিট যোগ হয়েছে"
        : "Payment found: the credits were added"
      : review
        ? bn
          ? "টাকা এসেছে কিন্তু অর্ডারের সাথে মেলেনি, যাচাইয়ে রাখা হয়েছে"
          : "Money arrived but doesn't match the order; it is kept for review"
        : bn
          ? "RFC Pay-তে এই অর্ডারের কোনো পেমেন্ট নেই"
          : "RFC Pay has no payment for this order",
  };
}

function settleError(r: Extract<AdminSettleResult, { ok: false }>, bn: boolean): string {
  switch (r.error) {
    case "not_found":
      return bn ? "অর্ডারটি পাওয়া যায়নি" : "Order not found";
    case "already_paid":
      return bn ? "এই অর্ডারের পেমেন্ট আগেই হয়ে গেছে" : "This order is already paid";
    case "trx_used":
      return bn ? "এই TrxID দিয়ে আগেই ক্রেডিট দেওয়া হয়েছে" : "Credits were already given for this TrxID";
    case "business_deleted":
      return bn ? "ব্যবসাটি মুছে ফেলা হয়েছে, ক্রেডিট দেওয়া যাবে না। টাকা ফেরত দিন।" : "The business was deleted, so no credits can be added. Refund the money.";
    case "not_open":
      return bn ? "অর্ডারটি আগেই সমাধান করা হয়েছে" : "This order was already settled";
  }
}

const approveSchema = z.object({
  orderId: idSchema,
  trxId: z
    .string()
    .trim()
    .min(6)
    .max(60)
    .regex(/^[A-Za-z0-9-]+$/),
  note: z.string().trim().max(300).default(""),
});

/** Gives the order's credits by hand. Only after the money was confirmed in RFC Pay or the bKash/Nagad/Rocket statement. */
export async function adminApproveCreditOrderAction(input: unknown): Promise<ActionResult> {
  const { admin, bn } = await guard();
  if (!admin) return fail(bn ? "আপনার এই কাজের অনুমতি নেই" : "You don't have permission to do that.");
  const v = approveSchema.safeParse(input);
  if (!v.success) {
    return {
      ok: false,
      message: bn ? "সঠিক TrxID দিন (৬-৬০ অক্ষর, শুধু ইংরেজি অক্ষর ও সংখ্যা)" : "Enter a valid TrxID (6-60 letters and digits)",
      fieldErrors: v.error.flatten().fieldErrors as Record<string, string[] | undefined>,
    };
  }

  const res = await approveOrderByAdmin({ ...v.data, adminId: admin.id });
  if (!res.ok) return fail(settleError(res, bn));

  const { order } = res;
  after(() =>
    sendWorkspaceTopupReviewedNotification({
      workspaceId: order.workspaceId,
      requestId: res.topupId ?? order.id,
      decision: "APPROVED",
      credits: order.credits,
      amountBdt: order.amountBdt,
      packageName: order.packageName,
    }),
  );
  revalidateAll();
  return {
    ok: true,
    message: bn ? `অ্যাপ্রুভ হয়েছে, ${order.credits} ক্রেডিট যোগ করা হয়েছে` : `Approved: ${order.credits} credits added`,
  };
}

const rejectSchema = z.object({
  orderId: idSchema,
  note: z.string().trim().min(3).max(300),
});

/** Rejects an unpaid order (refund outside the app), or closes the review of an extra payment on a paid order. */
export async function adminRejectCreditOrderAction(input: unknown): Promise<ActionResult> {
  const { admin, bn } = await guard();
  if (!admin) return fail(bn ? "আপনার এই কাজের অনুমতি নেই" : "You don't have permission to do that.");
  const v = rejectSchema.safeParse(input);
  if (!v.success) {
    return {
      ok: false,
      message: bn ? "কারণ লিখুন (কমপক্ষে ৩ অক্ষর)" : "Write a reason (at least 3 characters)",
      fieldErrors: v.error.flatten().fieldErrors as Record<string, string[] | undefined>,
    };
  }

  const res = await rejectOrderByAdmin({ ...v.data, adminId: admin.id });
  if (!res.ok) return fail(settleError(res, bn));

  const { order } = res;
  const wasPaid = (await prisma.creditOrder.findUnique({ where: { id: order.id }, select: { status: true } }))?.status === "PAID";
  if (!wasPaid) {
    after(() =>
      sendWorkspaceTopupReviewedNotification({
        workspaceId: order.workspaceId,
        requestId: order.id,
        decision: "REJECTED",
        credits: order.credits,
        amountBdt: order.amountBdt,
        packageName: order.packageName,
        adminNote: v.data.note,
      }),
    );
  }
  revalidateAll();
  return {
    ok: true,
    message: wasPaid
      ? bn
        ? "যাচাই বন্ধ করা হয়েছে"
        : "Review closed"
      : bn
        ? "অর্ডার রিজেক্ট করা হয়েছে"
        : "Order rejected",
  };
}

const trxSchema = z
  .string()
  .trim()
  .min(6)
  .max(60)
  .regex(/^[A-Za-z0-9-]+$/);

function gatewayError(error: unknown, bn: boolean): ActionResult<never> {
  console.error("[rfcpay] admin call failed:", error instanceof Error ? error.message : error);
  if (error instanceof RfcpayError && error.kind === "config") {
    return fail(bn ? "RFC Pay API key কাজ করছে না" : "RFC Pay refused the API key");
  }
  return fail(bn ? "RFC Pay-তে সংযোগ করা যায়নি, একটু পরে আবার চেষ্টা করুন" : "Couldn't reach RFC Pay, please try again shortly");
}

/** Looks up money RFC Pay received with this TrxID, before matching it to an order. Changes nothing. */
export async function lookupTransactionAction(
  input: unknown,
): Promise<ActionResult<{ trx: RfcpayTransaction | null; sameOrder: boolean }>> {
  const { admin, bn } = await guard();
  if (!admin) return fail(bn ? "আপনার এই কাজের অনুমতি নেই" : "You don't have permission to do that.");
  const v = z.object({ orderId: idSchema, trxId: trxSchema }).safeParse(input);
  if (!v.success) return fail(bn ? "সঠিক TrxID দিন (৬-৬০ অক্ষর, শুধু ইংরেজি অক্ষর ও সংখ্যা)" : "Enter a valid TrxID (6-60 letters and digits)");
  try {
    const trx = await lookupTransaction(v.data.trxId);
    return { ok: true, data: { trx, sameOrder: trx?.matchedOrderId === v.data.orderId } };
  } catch (error) {
    return gatewayError(error, bn);
  }
}

const matchSchema = z.object({
  orderId: idSchema,
  trxId: trxSchema,
  force: z.boolean().default(false),
  note: z.string().trim().max(300).default(""),
});

/**
 * Support case "I paid but got no credits" where RFC Pay never matched the money: attaches the TrxID to
 * the order's newest session in RFC Pay, then gives the credits. A forced match (different amount)
 * gives the package's credits as a manual approval, because the admin decided so.
 */
export async function adminMatchTransactionAction(input: unknown): Promise<ActionResult> {
  const { admin, bn } = await guard();
  if (!admin) return fail(bn ? "আপনার এই কাজের অনুমতি নেই" : "You don't have permission to do that.");
  const v = matchSchema.safeParse(input);
  if (!v.success) return fail(bn ? "সঠিক TrxID দিন (৬-৬০ অক্ষর, শুধু ইংরেজি অক্ষর ও সংখ্যা)" : "Enter a valid TrxID (6-60 letters and digits)");
  const { orderId, force, note } = v.data;
  const trxId = v.data.trxId.toUpperCase();

  const order = await prisma.creditOrder.findUnique({ where: { id: orderId } });
  if (!order) return fail(bn ? "অর্ডারটি পাওয়া যায়নি" : "Order not found");
  if (order.status === "PAID") return fail(bn ? "এই অর্ডারের পেমেন্ট আগেই হয়ে গেছে" : "This order is already paid");
  const paymentId = order.paymentIds.at(-1);
  if (!paymentId) return fail(bn ? "এই অর্ডারে কোনো চেকআউট খোলা হয়নি, তাই মেলানো যাবে না" : "No checkout was opened for this order, so nothing can be matched");

  let res;
  try {
    res = await matchPayment({ paymentId, trxId, force, note: note || `Aialap admin ${admin.email}`.slice(0, 300) });
  } catch (error) {
    return gatewayError(error, bn);
  }

  if (!res.ok) {
    if (res.code === "ALREADY_PAID") {
      // Paid in RFC Pay already: pick that payment up instead.
      const results = await reconcileOrder(order);
      for (const r of results) after(() => notifyPaymentResult(r));
      revalidateAll();
      return fail(
        bn
          ? "RFC Pay-তে এই সেশন আগেই পেইড। আবার চেক করা হয়েছে, পেজটা দেখে নিন।"
          : "This session is already paid in RFC Pay. It was checked again; see the page.",
      );
    }
    if (res.code === "AMOUNT_MISMATCH") {
      return fail(
        bn
          ? `টাকার পরিমাণ মেলেনি (অর্ডার ৳${res.sessionAmount ?? "?"}, এসেছে ৳${res.transactionAmount ?? "?"})। নিশ্চিত হলে "জোর করে মেলান" টিক দিন।`
          : `The amounts differ (order ${res.sessionAmount ?? "?"} BDT, received ${res.transactionAmount ?? "?"} BDT). Tick "force" if you're sure.`,
      );
    }
    if (res.code === "TRX_ALREADY_USED") {
      return fail(bn ? "এই TrxID আগেই অন্য একটি পেমেন্টে মেলানো হয়েছে" : "This TrxID is already matched to another payment");
    }
    return fail(bn ? "RFC Pay-তে এই TrxID পাওয়া যায়নি" : "RFC Pay has no such TrxID");
  }

  const trx = await lookupTransaction(trxId).catch(() => null);
  const sameAmount = toPaisa(res.amount) === order.amountBdt * 100;
  if (sameAmount) {
    const result = await markOrderPaid({
      orderId: order.id,
      paymentId,
      amount: res.amount,
      trxId: res.trxId,
      method: trx?.method ?? null,
      senderNumber: trx?.senderNumber ?? null,
      paidAt: trx?.receivedAt ?? null,
    });
    after(() => notifyPaymentResult(result));
    revalidateAll();
    if (result.outcome === "paid" || result.outcome === "already_paid") {
      return { ok: true, message: bn ? `মেলানো হয়েছে, ${order.credits} ক্রেডিট যোগ হয়েছে` : `Matched: ${order.credits} credits added` };
    }
    return fail(bn ? "RFC Pay-তে মেলানো হয়েছে, কিন্তু ক্রেডিট দেওয়া যায়নি। অর্ডারটি যাচাইয়ে আছে।" : "Matched in RFC Pay, but no credits were given. The order is kept for review.");
  }

  // Forced: RFC Pay recorded the real (different) amount; the package credits are an admin decision.
  const approved = await approveOrderByAdmin({
    orderId: order.id,
    trxId: res.trxId,
    paymentId,
    method: trx?.method ?? null,
    adminId: admin.id,
    note: `Forced match, received ${res.amount} BDT${note ? ` · ${note}` : ""}`.slice(0, 300),
  });
  if (!approved.ok) return fail(settleError(approved, bn));
  after(() =>
    sendWorkspaceTopupReviewedNotification({
      workspaceId: order.workspaceId,
      requestId: approved.topupId ?? order.id,
      decision: "APPROVED",
      credits: order.credits,
      amountBdt: order.amountBdt,
      packageName: order.packageName,
    }),
  );
  revalidateAll();
  return { ok: true, message: bn ? `জোর করে মেলানো হয়েছে, ${order.credits} ক্রেডিট যোগ হয়েছে` : `Force-matched: ${order.credits} credits added` };
}
