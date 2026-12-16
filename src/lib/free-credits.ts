import type { ChannelType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/*
 * One welcome bonus per Facebook Page / Instagram account (docs/next-module-account-lifecycle.md).
 * The email rule lives in provisionWorkspace(); this one catches a new email bringing a page that
 * already brought its bonus to another business. The merchant is warned (pageBonusRisk) before
 * connecting, and the connect actions refuse unless they agreed.
 */

const WITHDRAW_NOTE = "Welcome bonus withdrawn: this page already got free credits in another business";

type Db = Prisma.TransactionClient | typeof prisma;
export type PageRef = { type: ChannelType; externalId: string };

export function pageKey(type: ChannelType, externalId: string): string {
  return `${type}:${externalId}`;
}

/** Page keys (of `pages`) that already brought a welcome bonus to a different business. */
export async function pagesClaimedElsewhere(workspaceId: string, pages: PageRef[], db: Db = prisma): Promise<Set<string>> {
  if (pages.length === 0) return new Set();
  const claims = await db.freeCreditPageClaim.findMany({
    where: { pageKey: { in: pages.map((p) => pageKey(p.type, p.externalId)) }, workspaceId: { not: workspaceId } },
    select: { pageKey: true },
  });
  return new Set(claims.map((c) => c.pageKey));
}

/** Page keys (of `pages`) connected right now to another business that isn't being deleted: these get skipped. */
export async function pagesConnectedElsewhere(workspaceId: string, pages: PageRef[], db: Db = prisma): Promise<Set<string>> {
  if (pages.length === 0) return new Set();
  const rows = await db.channel.findMany({
    where: {
      OR: pages.map((p) => ({ type: p.type, externalId: p.externalId })),
      workspaceId: { not: workspaceId },
      workspace: { deletionRequestedAt: null, deletedAt: null },
    },
    select: { type: true, externalId: true },
  });
  return new Set(rows.map((r) => pageKey(r.type, r.externalId!)));
}

/** Of `pages`, the ones that would actually connect here (not held by another live business). */
export async function connectablePages(workspaceId: string, pages: PageRef[], db: Db = prisma): Promise<PageRef[]> {
  const elsewhere = await pagesConnectedElsewhere(workspaceId, pages, db);
  return pages.filter((p) => !elsewhere.has(pageKey(p.type, p.externalId)));
}

/** Free credits this workspace would lose if it connected one of `pages` (0 when nothing would change). */
export async function pageBonusRisk(workspaceId: string, pages: PageRef[], db: Db = prisma): Promise<number> {
  const elsewhere = await pagesClaimedElsewhere(workspaceId, pages, db);
  if (elsewhere.size === 0) return 0;
  const [bonus, already, ws] = await Promise.all([
    db.freeCreditClaim.findFirst({ where: { workspaceId }, select: { amount: true } }),
    db.creditTransaction.count({ where: { workspaceId, note: WITHDRAW_NOTE } }),
    db.workspace.findUnique({ where: { id: workspaceId }, select: { freeCredits: true } }),
  ]);
  if (!bonus || already > 0) return 0; // never got a welcome bonus, or it was already withdrawn
  return Math.max(0, Math.min(ws?.freeCredits ?? 0, bonus.amount));
}

/**
 * Record that `workspaceId` connected this page. If another business already claimed it, withdraw what is
 * left of this workspace's own welcome bonus (once). Returns the credits withdrawn.
 */
export async function claimPageBonus(workspaceId: string, type: ChannelType, externalId: string): Promise<number> {
  const key = pageKey(type, externalId);
  return prisma.$transaction(async (tx) => {
    const created = await tx.freeCreditPageClaim.createMany({ data: [{ pageKey: key, workspaceId }], skipDuplicates: true });
    if (created.count === 1) return 0;
    const amount = await pageBonusRisk(workspaceId, [{ type, externalId }], tx);
    if (amount <= 0) return 0;
    await tx.workspace.update({ where: { id: workspaceId }, data: { freeCredits: { decrement: amount } } });
    await tx.creditTransaction.create({
      data: { workspaceId, type: "ADMIN_DEDUCT", bucket: "FREE", amount: -amount, note: WITHDRAW_NOTE },
    });
    return amount;
  });
}

/** Warning shown before connecting, and the refusal when the merchant hasn't agreed to it. */
export function creditLossWarning(amount: number, bn: boolean): string {
  return bn
    ? `এই পেজটি আগে অন্য একটি অ্যাকাউন্টে ফ্রি ক্রেডিট পেয়েছিল। এখানে কানেক্ট করলে এই ব্যবসার ${amount}টি ফ্রি ক্রেডিট কেটে নেওয়া হবে। কেনা (পেইড) ক্রেডিট কাটা হবে না।`
    : `This page already got free credits in another account. Connecting it here removes ${amount} free credits from this business. Paid credits are not touched.`;
}

/**
 * A page still linked to a business whose owner deleted the account is released, so it can be connected
 * elsewhere. Returns true when the page is now free (or was never linked).
 */
export async function releasePageFromDeletedWorkspace(type: ChannelType, externalId: string): Promise<boolean> {
  const existing = await prisma.channel.findUnique({
    where: { type_externalId: { type, externalId } },
    select: { id: true, workspace: { select: { deletionRequestedAt: true, deletedAt: true } } },
  });
  if (!existing) return true;
  if (!existing.workspace.deletionRequestedAt && !existing.workspace.deletedAt) return false;
  await prisma.channel.delete({ where: { id: existing.id } });
  return true;
}

/** "Connected to another account" text: one page can be in one business only. */
export function connectedElsewhereMessage(bn: boolean): string {
  return bn
    ? "এই পেজটি অন্য একটি অ্যাকাউন্টে কানেক্ট করা আছে। একটি পেজ একসাথে একটি অ্যাকাউন্টেই থাকতে পারে। আগে ওই অ্যাকাউন্টের চ্যানেল পেজ থেকে রিমুভ করুন, তারপর এখানে কানেক্ট করুন।"
    : "This page is connected to another account. A page can be in one account at a time. Remove it there first (Channels), then connect it here.";
}
