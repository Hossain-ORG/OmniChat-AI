import type { CreditBucket } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Credit flow for AI replies:
 *   1. reserveCredit()  – atomically takes 1 credit (free first, then paid) BEFORE the LLM call,
 *                         so concurrent replies can never overdraw the balance.
 *   2a. commitCredit()  – after the reply is successfully delivered: writes the usage ledger row.
 *   2b. refundCredit()  – if generation or delivery fails: puts the credit back.
 * Net effect: exactly 1 credit is spent per successfully sent AI message.
 */
export async function reserveCredit(workspaceId: string): Promise<CreditBucket | null> {
  // Conditional decrements are executed as a single UPDATE ... WHERE credits > 0 (row-level atomic).
  const free = await prisma.workspace.updateMany({
    where: { id: workspaceId, freeCredits: { gt: 0 } },
    data: { freeCredits: { decrement: 1 } },
  });
  if (free.count === 1) return "FREE";

  const paid = await prisma.workspace.updateMany({
    where: { id: workspaceId, paidCredits: { gt: 0 } },
    data: { paidCredits: { decrement: 1 } },
  });
  if (paid.count === 1) return "PAID";

  await prisma.workspace.update({ where: { id: workspaceId }, data: { needsCreditTopUp: true } });
  return null;
}

export async function refundCredit(workspaceId: string, bucket: CreditBucket): Promise<void> {
  await prisma.workspace.update({
    where: { id: workspaceId },
    data: bucket === "FREE" ? { freeCredits: { increment: 1 } } : { paidCredits: { increment: 1 } },
  });
}

export async function commitCredit(
  workspaceId: string,
  bucket: CreditBucket,
  messageId: string | null,
  note = "AI reply",
): Promise<void> {
  await prisma.creditTransaction.create({
    data: { workspaceId, type: "USAGE", bucket, amount: -1, messageId, note },
  });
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

export class CreditAdjustmentError extends Error {}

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
  if (!Number.isInteger(amount) || amount <= 0) throw new CreditAdjustmentError("Amount must be a positive whole number");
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
        if (!ws) throw new CreditAdjustmentError("Workspace not found");
        throw new CreditAdjustmentError(
          `Cannot deduct ${amount}: only ${bucket === "FREE" ? ws.freeCredits : ws.paidCredits} ${bucket.toLowerCase()} credits available`,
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
