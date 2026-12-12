import type { CreditBucket } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const CREDIT_COSTS = {
  TEXT: 1,
  IMAGE: 2,
  VOICE: 3,
} as const;

export function calculateReplyCreditCost(opts: { hasImage?: boolean; hasVoice?: boolean }): number {
  return 1 + (opts.hasImage ? 1 : 0) + (opts.hasVoice ? 2 : 0);
}

export interface CreditReservation {
  free: number;
  paid: number;
}

/**
 * Credit flow for AI replies:
 *   1. reserveCredit()  – atomically reserves `cost` credits (free first, then paid) BEFORE the LLM call,
 *                         so concurrent replies can never overdraw the balance.
 *   2a. commitCredit()  – after the reply is successfully delivered: writes the usage ledger row(s).
 *   2b. refundCredit()  – if generation or delivery fails: puts the reserved credits back.
 */
export async function reserveCredit(workspaceId: string, cost = 1): Promise<CreditReservation | null> {
  if (!Number.isInteger(cost) || cost <= 0) cost = 1;

  return prisma.$transaction(async (tx) => {
    const ws = await tx.workspace.findUnique({
      where: { id: workspaceId },
      select: { freeCredits: true, paidCredits: true },
    });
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

    return { free: freeTake, paid: paidTake };
  });
}

export async function refundCredit(workspaceId: string, reservation: CreditReservation): Promise<void> {
  if (reservation.free <= 0 && reservation.paid <= 0) return;
  await prisma.workspace.update({
    where: { id: workspaceId },
    data: {
      ...(reservation.free > 0 ? { freeCredits: { increment: reservation.free } } : {}),
      ...(reservation.paid > 0 ? { paidCredits: { increment: reservation.paid } } : {}),
    },
  });
}

export async function commitCredit(
  workspaceId: string,
  reservation: CreditReservation,
  messageId: string | null,
  note = "AI reply",
): Promise<void> {
  const entries: Array<{ workspaceId: string; type: "USAGE"; bucket: CreditBucket; amount: number; messageId: string | null; note: string }> = [];
  if (reservation.free > 0) {
    entries.push({ workspaceId, type: "USAGE", bucket: "FREE", amount: -reservation.free, messageId, note });
  }
  if (reservation.paid > 0) {
    entries.push({ workspaceId, type: "USAGE", bucket: "PAID", amount: -reservation.paid, messageId, note });
  }
  if (entries.length > 0) {
    await prisma.creditTransaction.createMany({ data: entries });
  }

  const ws = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { freeCredits: true, paidCredits: true },
  });
  if (ws && ws.freeCredits + ws.paidCredits <= 0) {
    await prisma.workspace.update({ where: { id: workspaceId }, data: { needsCreditTopUp: true } });
  }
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
