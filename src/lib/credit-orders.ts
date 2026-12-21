import type { CreditOrder, Prisma, PrismaClient } from "@prisma/client";
import { logActivity } from "@/lib/activity";
import { env } from "@/lib/env";
import { sendAdminAlertNotification, sendWorkspaceTopupReviewedNotification } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { closedEventSchema, getPaymentStatus, paidEventSchema, toPaisa, verifyWebhook } from "@/lib/rfcpay";
import { normalizeBdPhone } from "@/lib/utils";

/**
 * Credit purchases paid through RFC Pay. markOrderPaid is the only place that turns a payment into
 * credits; the webhook and the return-page fallback both go through it.
 */

type Db = Pick<PrismaClient, "$transaction" | "creditOrder">;

export interface PaidPayment {
  orderId: string;
  paymentId: string;
  amount: string | number;
  method?: string | null;
  senderNumber?: string | null;
  trxId?: string | null;
  paidAt?: string | null;
}

/** Money arrived but no credits were given: a super admin has to look at it. */
export type ReviewReason =
  | "amount_mismatch"
  | "unknown_order"
  | "unknown_payment"
  | "paid_twice"
  | "trx_used"
  | "business_deleted";

export type MarkPaidResult =
  | {
      outcome: "paid";
      order: Pick<CreditOrder, "id" | "workspaceId" | "userId" | "packageName" | "amountBdt" | "credits">;
      workspaceName: string;
      topupId: string;
      trxId: string;
      method: string | null;
    }
  | { outcome: "already_paid" }
  | {
      outcome: "review";
      reason: ReviewReason;
      /** False when this payment was already reported (webhook retry, polling). */
      firstTime: boolean;
      payment: PaidPayment;
      workspace: { id: string; name: string } | null;
    };

const METHOD_LABEL: Record<string, string> = { bkash: "bKash", nagad: "Nagad", rocket: "Rocket" };
const methodLabel = (m: string | null | undefined) => (m ? (METHOD_LABEL[m.toLowerCase()] ?? m.slice(0, 20)) : "RFC Pay");

/**
 * Marks the order paid and adds its credits in one transaction. Safe to call any number of times for
 * the same payment: only the call that flips it to PAID delivers. An EXPIRED or CANCELLED order is
 * still paid: a late SMS can settle a session the gateway already closed.
 */
export async function markOrderPaid(payment: PaidPayment, db: Db = prisma): Promise<MarkPaidResult> {
  const result = await db.$transaction(async (tx): Promise<MarkPaidResult> => {
    const order = await tx.creditOrder.findUnique({
      where: { id: payment.orderId },
      include: { workspace: { select: { name: true, deletedAt: true } } },
    });
    const review = (reason: ReviewReason): MarkPaidResult => ({
      outcome: "review",
      reason,
      firstTime: true,
      payment,
      workspace: order ? { id: order.workspaceId, name: order.workspace.name } : null,
    });

    if (!order) return review("unknown_order");
    if (!order.paymentIds.includes(payment.paymentId)) return review("unknown_payment");
    if (order.status === "PAID") {
      return order.paidPaymentId === payment.paymentId ? { outcome: "already_paid" } : review("paid_twice");
    }
    if (toPaisa(payment.amount) !== order.amountBdt * 100) return review("amount_mismatch");
    if (order.workspace.deletedAt) return review("business_deleted");

    const trxId = payment.trxId?.trim().toUpperCase().slice(0, 60) || null;
    if (trxId) {
      // The same bKash TrxID must never pay out twice, also not next to an old manual top-up request.
      const used = await tx.creditTopupRequest.findFirst({
        where: { transactionId: trxId, status: "APPROVED" },
        select: { id: true },
      });
      if (used) return review("trx_used");
    }

    const now = new Date();
    const paidAt = payment.paidAt ? new Date(payment.paidAt) : now;
    const method = payment.method?.toLowerCase().slice(0, 20) || null;
    const claimed = await tx.creditOrder.updateMany({
      where: { id: order.id, status: { not: "PAID" } },
      data: {
        status: "PAID",
        paidPaymentId: payment.paymentId,
        trxId,
        method,
        paidAt: Number.isNaN(paidAt.getTime()) ? now : paidAt,
      },
    });
    if (claimed.count !== 1) {
      // Another webhook or status check got here first.
      const current = await tx.creditOrder.findUnique({ where: { id: order.id }, select: { paidPaymentId: true } });
      return current?.paidPaymentId === payment.paymentId ? { outcome: "already_paid" } : review("paid_twice");
    }

    const transactionId = trxId ?? `RFCPAY-${payment.paymentId}`.slice(0, 60);
    const topup = await addOrderCredits(tx, order, {
      transactionId,
      senderNumber: payment.senderNumber ? normalizeBdPhone(payment.senderNumber) : null,
      topupNote: `RFC Pay · ${methodLabel(method)}`,
      ledgerNote: `${methodLabel(method)} · RFC Pay (${order.amountBdt} BDT) · TrxID ${transactionId}`,
    });

    return {
      outcome: "paid",
      order: {
        id: order.id,
        workspaceId: order.workspaceId,
        userId: order.userId,
        packageName: order.packageName,
        amountBdt: order.amountBdt,
        credits: order.credits,
      },
      workspaceName: order.workspace.name,
      topupId: topup.id,
      trxId: transactionId,
      method,
    };
  });

  if (result.outcome === "review") {
    console.error(
      `[rfcpay] needs manual review (${result.reason}): order ${payment.orderId}, payment ${payment.paymentId}, amount ${payment.amount}`,
    );
    if (result.workspace) {
      const flagged = await db.creditOrder.updateMany({
        where: { id: payment.orderId, NOT: { flaggedPaymentIds: { has: payment.paymentId } } },
        // A new problem payment reopens the review even if an admin settled an earlier one.
        data: { flaggedPaymentIds: { push: payment.paymentId }, resolvedAt: null, resolvedById: null },
      });
      result.firstTime = flagged.count === 1;
    }
  }
  return result;
}

type OrderForCredits = Pick<CreditOrder, "workspaceId" | "userId" | "packageId" | "packageName" | "amountBdt" | "credits">;

/**
 * Inside the transaction that flipped the order to PAID: adds the credits and writes the approved
 * top-up row, which finance, the charts and the top-up lists count.
 */
async function addOrderCredits(
  tx: Prisma.TransactionClient,
  order: OrderForCredits,
  opts: { transactionId: string; senderNumber: string | null; topupNote: string; ledgerNote: string; adminId?: string },
): Promise<{ id: string }> {
  const now = new Date();
  const topup = await tx.creditTopupRequest.create({
    data: {
      workspaceId: order.workspaceId,
      userId: order.userId,
      packageId: order.packageId,
      packageName: order.packageName,
      amountBdt: order.amountBdt,
      credits: order.credits,
      senderNumber: opts.senderNumber,
      transactionId: opts.transactionId,
      status: "APPROVED",
      adminNote: opts.topupNote.slice(0, 500),
      reviewedById: opts.adminId ?? null,
      reviewedAt: now,
      seenByUser: false,
    },
    select: { id: true },
  });
  await tx.workspace.update({
    where: { id: order.workspaceId },
    data: { paidCredits: { increment: order.credits }, needsCreditTopUp: false },
  });
  await tx.creditTransaction.create({
    data: {
      workspaceId: order.workspaceId,
      type: "TOPUP",
      bucket: "PAID",
      amount: order.credits,
      actorUserId: opts.adminId ?? null,
      note: opts.ledgerNote.slice(0, 500),
    },
  });
  return topup;
}

export type AdminSettleResult =
  | { ok: true; order: OrderForCredits & { id: string }; topupId?: string }
  | { ok: false; error: "not_found" | "already_paid" | "trx_used" | "business_deleted" | "not_open" };

/**
 * Super admin approves an unpaid order by hand (support case: the money arrived but the order is stuck
 * in review, or the gateway is down). `trxId` is required so the same bKash TrxID can never pay out
 * twice, also not next to an automatic payment.
 */
export async function approveOrderByAdmin(
  input: {
    orderId: string;
    trxId: string;
    note: string;
    adminId: string;
    /** The RFC Pay session the money was matched to, so its late payment.paid webhook counts as already paid. */
    paymentId?: string;
    method?: string | null;
  },
  db: Pick<PrismaClient, "$transaction"> = prisma,
): Promise<AdminSettleResult> {
  return db.$transaction(async (tx): Promise<AdminSettleResult> => {
    const order = await tx.creditOrder.findUnique({
      where: { id: input.orderId },
      include: { workspace: { select: { deletedAt: true } } },
    });
    if (!order) return { ok: false, error: "not_found" };
    if (order.status === "PAID") return { ok: false, error: "already_paid" };
    if (order.workspace.deletedAt) return { ok: false, error: "business_deleted" };

    const trxId = input.trxId.trim().toUpperCase().slice(0, 60);
    const used = await tx.creditTopupRequest.findFirst({
      where: { transactionId: trxId, status: "APPROVED" },
      select: { id: true },
    });
    if (used) return { ok: false, error: "trx_used" };

    const now = new Date();
    const claimed = await tx.creditOrder.updateMany({
      where: { id: order.id, status: { not: "PAID" } },
      data: {
        status: "PAID",
        trxId,
        method: input.method?.toLowerCase().slice(0, 20) || "manual",
        paidPaymentId: input.paymentId ?? null,
        paidAt: now,
        resolvedById: input.adminId,
        resolvedAt: now,
        resolvedNote: input.note || null,
      },
    });
    if (claimed.count !== 1) return { ok: false, error: "already_paid" };

    const topup = await addOrderCredits(tx, order, {
      transactionId: trxId,
      senderNumber: null,
      topupNote: `RFC Pay · ${input.note ? `Manual approval: ${input.note}` : "Manual approval"}`,
      ledgerNote: `RFC Pay manual approval (${order.amountBdt} BDT) · TrxID ${trxId}${input.note ? ` · ${input.note}` : ""}`,
      adminId: input.adminId,
    });
    return { ok: true, order, topupId: topup.id };
  });
}

/**
 * Super admin settles an order without giving credits: an unpaid one is rejected (CANCELLED, the note
 * is shown to the customer; any money is refunded outside the app), and a paid one with an extra
 * flagged payment just has that review closed. A late payment can still pay a rejected order, so
 * reject only after the money is refunded or never arrived.
 */
export async function rejectOrderByAdmin(
  input: { orderId: string; note: string; adminId: string },
  db: Pick<PrismaClient, "creditOrder"> = prisma,
): Promise<AdminSettleResult> {
  const order = await db.creditOrder.findUnique({ where: { id: input.orderId } });
  if (!order) return { ok: false, error: "not_found" };
  if (order.status === "PAID" && order.flaggedPaymentIds.length === 0) return { ok: false, error: "already_paid" };
  if (order.resolvedAt && order.status !== "PENDING") return { ok: false, error: "not_open" };
  const now = new Date();
  const done = await db.creditOrder.updateMany({
    where: { id: order.id, status: order.status },
    data: {
      ...(order.status === "PAID" ? {} : { status: "CANCELLED" as const }),
      resolvedById: input.adminId,
      resolvedAt: now,
      resolvedNote: input.note,
    },
  });
  return done.count === 1 ? { ok: true, order } : { ok: false, error: "not_open" };
}

/** True while money arrived on the order without credits and no admin has settled it yet. */
export const needsReview = (o: Pick<CreditOrder, "flaggedPaymentIds" | "resolvedAt">) =>
  o.flaggedPaymentIds.length > 0 && !o.resolvedAt;

const REVIEW_TEXT: Record<ReviewReason, { bn: string; en: string }> = {
  amount_mismatch: { bn: "অর্ডারের টাকার সাথে মেলেনি", en: "Amount doesn't match the order" },
  unknown_order: { bn: "অর্ডার পাওয়া যায়নি", en: "Order not found" },
  unknown_payment: { bn: "পেমেন্ট আইডি এই অর্ডারের নয়", en: "Payment ID is not from this order" },
  paid_twice: { bn: "একই অর্ডারে দুবার পেমেন্ট হয়েছে", en: "The same order was paid twice" },
  trx_used: { bn: "এই TrxID আগেই ব্যবহার হয়েছে", en: "This TrxID was already used" },
  business_deleted: { bn: "ব্যবসাটি মুছে ফেলা হয়েছে", en: "The business was deleted" },
};

/** Slow follow-up (notifications, activity log). Run it after the response is sent. */
export async function notifyPaymentResult(result: MarkPaidResult): Promise<void> {
  if (result.outcome === "paid") {
    const { order } = result;
    await Promise.allSettled([
      sendWorkspaceTopupReviewedNotification({
        workspaceId: order.workspaceId,
        requestId: result.topupId,
        decision: "APPROVED",
        credits: order.credits,
        amountBdt: order.amountBdt,
        packageName: order.packageName,
      }),
      sendAdminAlertNotification({
        type: "payment",
        workspaceName: result.workspaceName,
        packageName: order.packageName,
        amountBdt: order.amountBdt,
        transactionId: result.trxId,
      }),
      logActivity({
        workspaceId: order.workspaceId,
        actorUserId: order.userId,
        action: "billing.paid",
        summary: `${order.packageName} · ${order.amountBdt} BDT`,
      }),
    ]);
  } else if (result.outcome === "review" && result.firstTime) {
    const { payment, workspace } = result;
    const detail = `৳${payment.amount} · TrxID ${payment.trxId || "—"} · ${payment.orderId}`;
    await sendAdminAlertNotification({
      type: "payment-review",
      paymentId: payment.paymentId,
      workspaceId: workspace?.id ?? null,
      workspaceName: workspace?.name ?? null,
      reasonBn: REVIEW_TEXT[result.reason].bn,
      reasonEn: REVIEW_TEXT[result.reason].en,
      detail,
    });
  }
}

export type ClosedReason = "expired" | "cancelled" | "failed";

/**
 * The gateway says checkout session `paymentId` ended without money. The order becomes EXPIRED or
 * CANCELLED, but only when that session is still its newest one (a retry may have opened another).
 * It stays payable: markOrderPaid accepts a late payment on it.
 */
export async function markOrderClosed(
  orderId: string,
  paymentId: string,
  reason: ClosedReason,
  db: Pick<PrismaClient, "creditOrder"> = prisma,
): Promise<boolean> {
  const order = await db.creditOrder.findUnique({
    where: { id: orderId },
    select: { status: true, paymentIds: true, flaggedPaymentIds: true, resolvedAt: true },
  });
  if (!order || order.status !== "PENDING" || order.paymentIds.at(-1) !== paymentId) return false;
  if (needsReview(order)) return false; // money arrived on it: it stays "being checked"
  // Matching the whole list means no retry pushed a newer session in between.
  const closed = await db.creditOrder.updateMany({
    where: { id: orderId, status: "PENDING", paymentIds: { equals: order.paymentIds } },
    data: { status: reason === "expired" ? "EXPIRED" : "CANCELLED" },
  });
  return closed.count === 1;
}

/**
 * Fallback for a missed webhook: asks the gateway about the payments SAVED on this order (never one
 * from a URL) and marks the order paid when one of them is. When none is paid and the newest session
 * has ended, the order is closed. Gateway errors count as "not known yet".
 */
export async function reconcileOrder(
  order: Pick<CreditOrder, "id" | "paymentIds">,
  db: Db = prisma,
): Promise<MarkPaidResult[]> {
  // A late SMS can settle an earlier session, so the last few are checked, not only the newest.
  const ids = [...new Set(order.paymentIds)].slice(-3);
  const answers = await Promise.allSettled(ids.map((id) => getPaymentStatus(id)));
  const results: MarkPaidResult[] = [];
  for (const a of answers) {
    if (a.status === "fulfilled" && a.value.orderId === order.id && a.value.status === "paid") {
      results.push(await markOrderPaid(a.value, db));
    }
  }
  const newest = answers.at(-1);
  if (
    results.length === 0 &&
    newest?.status === "fulfilled" &&
    newest.value.orderId === order.id &&
    newest.value.paymentId === order.paymentIds.at(-1) &&
    (newest.value.status === "expired" || newest.value.status === "cancelled" || newest.value.status === "failed")
  ) {
    await markOrderClosed(order.id, newest.value.paymentId, newest.value.status, db);
  }
  return results;
}

/**
 * The RFC Pay webhook. 2xx = done, don't retry; 401 = not signed by us; 5xx = temporary, please retry.
 * `result` is for notifyPaymentResult, after the response.
 */
export async function handleRfcpayWebhook(
  rawBody: string,
  headers: { timestamp: string | null; signature: string | null },
  db: Db = prisma,
): Promise<{ status: number; message: string; result?: MarkPaidResult }> {
  const secret = env.rfcpayWebhookSecret;
  if (!secret) {
    console.error("[rfcpay] RFCPAY_WEBHOOK_SECRET is not set; webhook refused.");
    return { status: 503, message: "Webhook is not configured" };
  }
  if (!verifyWebhook(rawBody, headers, secret)) return { status: 401, message: "Invalid signature" };

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return { status: 400, message: "Invalid JSON" };
  }
  const event = (json as { event?: unknown } | null)?.event;
  if (event === "payment.expired" || event === "payment.cancelled" || event === "payment.failed") {
    const closed = closedEventSchema.safeParse(json);
    if (!closed.success) return { status: 400, message: "Invalid payload" };
    try {
      const { orderId, paymentId } = closed.data;
      const reason = closed.data.event.slice("payment.".length) as ClosedReason;
      const changed = await markOrderClosed(orderId, paymentId, reason, db);
      return { status: 200, message: changed ? "closed" : "unchanged" };
    } catch (error) {
      console.error("[rfcpay] close webhook failed, RFC Pay will retry:", error);
      return { status: 500, message: "Temporary error" };
    }
  }
  if (event !== "payment.paid") return { status: 200, message: "Event ignored" };
  const parsed = paidEventSchema.safeParse(json);
  if (!parsed.success) {
    console.error("[rfcpay] payment.paid webhook has an unexpected shape:", parsed.error.issues.map((i) => i.path.join(".")));
    return { status: 400, message: "Invalid payload" };
  }

  try {
    const result = await markOrderPaid(parsed.data, db);
    return { status: 200, message: result.outcome, result };
  } catch (error) {
    console.error("[rfcpay] webhook failed, RFC Pay will retry:", error);
    return { status: 500, message: "Temporary error" };
  }
}
