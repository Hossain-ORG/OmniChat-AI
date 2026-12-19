import type { CreditBucket, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { LOW_CREDIT_THRESHOLD, sendDailyLimitNotification, sendLowCreditNotification } from "@/lib/notifications";
import { dhakaDayStart } from "@/lib/schedule";

import { CREDIT_COSTS, MODERATION_CHECKS_PER_CREDIT } from "@/lib/credit-costs";

export { CREDIT_COSTS, calculateReplyCreditCost } from "@/lib/credit-costs";

export interface CreditReservation {
  free: number;
  paid: number;
  /** Ledger rows written at reservation time (pending until committed). */
  txIds: string[];
}

/** A reservation still pending after this long belongs to a crashed/timed-out request: refund it. */
const STALE_RESERVATION_MS = 30 * 60 * 1000;

/**
 * Credit flow for AI replies:
 *   1. reserveCredit()  – atomically takes `cost` credits (free first, then paid) BEFORE the LLM call,
 *                         so concurrent replies can never overdraw the balance, and writes the usage
 *                         ledger row(s) as `pending` in the same transaction. Balance and ledger
 *                         therefore always agree, even if the process dies mid-reply.
 *   2a. commitCredit()  – after the reply is delivered: marks the rows final and links the message.
 *   2b. refundCredit()  – if generation or delivery fails: deletes the pending rows and returns the
 *                         credits. Idempotent: only rows that are still pending are refunded.
 *   3. Pending rows older than 30 minutes (crash, function timeout) are refunded automatically the
 *      next time the workspace reserves credits, so a customer never pays for a reply that never ran.
 */
export async function reserveCredit(workspaceId: string, cost: number = CREDIT_COSTS.TEXT, note = "AI reply (processing)"): Promise<CreditReservation | null> {
  if (!Number.isInteger(cost) || cost <= 0) cost = CREDIT_COSTS.TEXT;

  await refundStaleReservations(workspaceId).catch((err) =>
    console.error("[credits] stale reservation sweep failed:", err),
  );

  return prisma.$transaction(async (tx) => {
    const ws = await tx.workspace.findUnique({
      where: { id: workspaceId },
      select: { freeCredits: true, paidCredits: true, dailyCreditLimit: true },
    });
    // The owner's daily cap: stop for today without flagging the balance as empty.
    if (ws?.dailyCreditLimit != null && (await usedToday(tx, workspaceId)) + cost > ws.dailyCreditLimit) return null;
    if (!ws || ws.freeCredits + ws.paidCredits < cost) {
      await tx.workspace.update({ where: { id: workspaceId }, data: { needsCreditTopUp: true } });
      return null;
    }

    const freeTake = Math.min(ws.freeCredits, cost);
    const paidTake = cost - freeTake;

    if (freeTake > 0) {
      const freeRes = await tx.workspace.updateMany({
        where: { id: workspaceId, freeCredits: { gte: freeTake } },
        data: { freeCredits: { decrement: freeTake } },
      });
      if (freeRes.count !== 1) return null;
    }

    if (paidTake > 0) {
      const paidRes = await tx.workspace.updateMany({
        where: { id: workspaceId, paidCredits: { gte: paidTake } },
        data: { paidCredits: { decrement: paidTake } },
      });
      if (paidRes.count !== 1) {
        if (freeTake > 0) {
          await tx.workspace.update({
            where: { id: workspaceId },
            data: { freeCredits: { increment: freeTake } },
          });
        }
        return null;
      }
    }

    const txIds: string[] = [];
    if (freeTake > 0) {
      const row = await tx.creditTransaction.create({
        data: { workspaceId, type: "USAGE", bucket: "FREE", amount: -freeTake, note, pending: true },
        select: { id: true },
      });
      txIds.push(row.id);
    }
    if (paidTake > 0) {
      const row = await tx.creditTransaction.create({
        data: { workspaceId, type: "USAGE", bucket: "PAID", amount: -paidTake, note, pending: true },
        select: { id: true },
      });
      txIds.push(row.id);
    }

    return { free: freeTake, paid: paidTake, txIds };
  });
}

/** Credits the AI spent since midnight (Bangladesh time), pending reservations included. */
async function usedToday(db: Prisma.TransactionClient | typeof prisma, workspaceId: string): Promise<number> {
  const sum = await db.creditTransaction.aggregate({
    where: { workspaceId, type: "USAGE", createdAt: { gte: dhakaDayStart() } },
    _sum: { amount: true },
  });
  return -(sum._sum.amount ?? 0);
}

/**
 * After reserveCredit() said no: was it the daily cap rather than an empty balance?
 * Tells the owner once a day when it was.
 */
export async function dailyLimitReached(workspaceId: string, cost: number = CREDIT_COSTS.TEXT): Promise<boolean> {
  const ws = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { dailyCreditLimit: true, freeCredits: true, paidCredits: true },
  });
  if (!ws || ws.dailyCreditLimit == null) return false;
  if (ws.freeCredits + ws.paidCredits < cost) return false;
  const used = await usedToday(prisma, workspaceId);
  if (used + cost <= ws.dailyCreditLimit) return false;
  await sendDailyLimitNotification({ workspaceId, limit: ws.dailyCreditLimit }).catch((err) =>
    console.error("[credits] daily-limit notification failed:", err),
  );
  return true;
}

/** Deletes still-pending ledger rows and gives their credits back, in one transaction. */
async function refundPendingRows(workspaceId: string, where: Prisma.CreditTransactionWhereInput): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const rows = await tx.creditTransaction.findMany({
      where: { ...where, workspaceId, pending: true },
      select: { id: true, bucket: true, amount: true },
    });
    if (rows.length === 0) return;
    // Delete first and only refund what this call actually removed (guards against double refunds).
    const deleted = await tx.creditTransaction.deleteMany({ where: { id: { in: rows.map((r) => r.id) }, pending: true } });
    if (deleted.count !== rows.length) throw new Error("Concurrent refund detected; retry");
    const free = rows.filter((r) => r.bucket === "FREE").reduce((n, r) => n - r.amount, 0);
    const paid = rows.filter((r) => r.bucket === "PAID").reduce((n, r) => n - r.amount, 0);
    await tx.workspace.update({
      where: { id: workspaceId },
      data: {
        ...(free > 0 ? { freeCredits: { increment: free } } : {}),
        ...(paid > 0 ? { paidCredits: { increment: paid } } : {}),
        needsCreditTopUp: false,
      },
    });
  });
}

async function refundStaleReservations(workspaceId: string): Promise<void> {
  await refundPendingRows(workspaceId, { createdAt: { lt: new Date(Date.now() - STALE_RESERVATION_MS) } });
}

export async function refundCredit(workspaceId: string, reservation: CreditReservation): Promise<void> {
  if (reservation.txIds.length === 0) return;
  await refundPendingRows(workspaceId, { id: { in: reservation.txIds } });
}

export async function commitCredit(
  workspaceId: string,
  reservation: CreditReservation,
  messageId: string | null,
  note = "AI reply",
): Promise<void> {
  if (reservation.txIds.length > 0) {
    const updated = await prisma.creditTransaction.updateMany({
      where: { id: { in: reservation.txIds }, workspaceId, pending: true },
      data: { pending: false, messageId, note },
    });
    if (updated.count !== reservation.txIds.length) {
      console.warn(`[credits] commit found ${updated.count}/${reservation.txIds.length} pending rows (already swept?)`);
    }
  }

  const ws = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { freeCredits: true, paidCredits: true, lowCreditThreshold: true },
  });
  if (!ws) return;
  const after = ws.freeCredits + ws.paidCredits;
  if (after <= 0) {
    await prisma.workspace.update({ where: { id: workspaceId }, data: { needsCreditTopUp: true } });
  }

  // Warn once per threshold crossing (below 15, then empty) — not on every reply after that.
  const before = after + reservation.free + reservation.paid;
  if (lowCreditCrossed(before, after, ws.lowCreditThreshold)) {
    await sendLowCreditNotification({ workspaceId, balance: after }).catch((err) =>
      console.error("[credits] low-credit notification failed:", err),
    );
  }
}

/** True when a charge took the balance below the warning threshold (the owner's, or the default), or to zero. */
export function lowCreditCrossed(before: number, after: number, threshold: number = LOW_CREDIT_THRESHOLD): boolean {
  return (threshold > 0 && before >= threshold && after < threshold) || (before > 0 && after <= 0);
}

export async function addPaidCredits(workspaceId: string, amount: number, note: string): Promise<void> {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("Credit amount must be a positive integer");
  await prisma.$transaction([
    prisma.workspace.update({
      where: { id: workspaceId },
      data: { paidCredits: { increment: amount }, needsCreditTopUp: false },
    }),
    prisma.creditTransaction.create({
      data: { workspaceId, type: "TOPUP", bucket: "PAID", amount, note },
    }),
  ]);
}

export function totalCredits(ws: { freeCredits: number; paidCredits: number }): number {
  return ws.freeCredits + ws.paidCredits;
}

export type CreditAdjustmentErrorDetails =
  | { code: "INVALID_AMOUNT" }
  | { code: "NOT_FOUND" }
  | { code: "INSUFFICIENT"; amount: number; available: number; bucket: CreditBucket };

export class CreditAdjustmentError extends Error {
  readonly details?: CreditAdjustmentErrorDetails;
  constructor(message: string, details?: CreditAdjustmentErrorDetails) {
    super(message);
    this.details = details;
  }
}

/**
 * Manual credit adjustment by a platform admin. Deductions are conditional (never below zero)
 * and every adjustment is written to the audit ledger with the acting admin.
 */
export async function adminAdjustCredits(params: {
  workspaceId: string;
  direction: "GRANT" | "DEDUCT";
  bucket: CreditBucket;
  amount: number;
  reason: string;
  actorUserId: string;
}): Promise<{ freeCredits: number; paidCredits: number }> {
  const { workspaceId, direction, bucket, amount, reason, actorUserId } = params;
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new CreditAdjustmentError("Amount must be a positive whole number", { code: "INVALID_AMOUNT" });
  }
  const field = bucket === "FREE" ? "freeCredits" : "paidCredits";

  return prisma.$transaction(async (tx) => {
    if (direction === "GRANT") {
      await tx.workspace.update({
        where: { id: workspaceId },
        data: { [field]: { increment: amount }, needsCreditTopUp: false },
      });
    } else {
      const updated = await tx.workspace.updateMany({
        where: { id: workspaceId, [field]: { gte: amount } },
        data: { [field]: { decrement: amount } },
      });
      if (updated.count !== 1) {
        const ws = await tx.workspace.findUnique({ where: { id: workspaceId }, select: { freeCredits: true, paidCredits: true } });
        if (!ws) throw new CreditAdjustmentError("Workspace not found", { code: "NOT_FOUND" });
        const available = bucket === "FREE" ? ws.freeCredits : ws.paidCredits;
        throw new CreditAdjustmentError(
          `Cannot deduct ${amount}: only ${available} ${bucket.toLowerCase()} credits available`,
          { code: "INSUFFICIENT", amount, available, bucket },
        );
      }
    }

    await tx.creditTransaction.create({
      data: {
        workspaceId,
        type: direction === "GRANT" ? "ADMIN_GRANT" : "ADMIN_DEDUCT",
        bucket,
        amount: direction === "GRANT" ? amount : -amount,
        note: reason,
        actorUserId,
      },
    });

    const ws = await tx.workspace.findUniqueOrThrow({
      where: { id: workspaceId },
      select: { freeCredits: true, paidCredits: true },
    });
    if (ws.freeCredits + ws.paidCredits <= 0) {
      await tx.workspace.update({ where: { id: workspaceId }, data: { needsCreditTopUp: true } });
    }
    return ws;
  });
}

/**
 * Count one AI comment-moderation check and bill 1 credit for every MODERATION_CHECKS_PER_CREDIT
 * checks. The batch is claimed with a conditional decrement, so concurrent checks never bill twice;
 * if the balance is empty the batch is put back and billed after the next top-up.
 */
export async function recordModerationCheck(workspaceId: string): Promise<void> {
  const n = MODERATION_CHECKS_PER_CREDIT;
  await prisma.workspace.update({ where: { id: workspaceId }, data: { moderationChecks: { increment: 1 } } });
  const claimed = await prisma.workspace.updateMany({
    where: { id: workspaceId, moderationChecks: { gte: n } },
    data: { moderationChecks: { decrement: n } },
  });
  if (claimed.count === 0) return;

  const bucket = await reserveCredit(workspaceId, 1, "Comment moderation (processing)");
  if (!bucket) {
    await prisma.workspace.update({ where: { id: workspaceId }, data: { moderationChecks: { increment: n } } });
    return;
  }
  await commitCredit(workspaceId, bucket, null, `Comment moderation: ${n} AI checks`);
}
