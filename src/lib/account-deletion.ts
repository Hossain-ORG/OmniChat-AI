import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ACCOUNT_PURGE_DAYS } from "@/lib/account-lifecycle";
import { TEAM_TX_OPTIONS } from "@/lib/team";
import { logActivity } from "@/lib/activity";

/*
 * Account deletion:
 *  - requestAccountDeletion: soft. Bot stops, Meta tokens removed, team removed. Restorable.
 *  - restoreAccount: back to ACTIVE (Facebook / Instagram pages must be connected again).
 *  - purgeUser: the business data is removed for good. The credit ledger, top-up requests, an empty
 *    workspace row, an anonymised user row and the email's free-credit claim stay.
 */

/** Workspaces this user owns alone: deleting the account deletes these businesses too. */
async function soleOwnedWorkspaceIds(tx: Prisma.TransactionClient, userId: string): Promise<string[]> {
  const owned = await tx.membership.findMany({
    where: { userId, role: "OWNER", workspace: { deletedAt: null } },
    select: { workspaceId: true },
  });
  const ids: string[] = [];
  for (const { workspaceId } of owned) {
    const otherOwners = await tx.membership.count({ where: { workspaceId, role: "OWNER", userId: { not: userId } } });
    if (otherOwners === 0) ids.push(workspaceId);
  }
  return ids;
}

export async function requestAccountDeletion(userId: string): Promise<{ workspaceIds: string[]; removedMembers: number }> {
  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const workspaceIds = await soleOwnedWorkspaceIds(tx, userId);
    let removedMembers = 0;
    if (workspaceIds.length > 0) {
      await tx.workspace.updateMany({ where: { id: { in: workspaceIds } }, data: { deletionRequestedAt: now } });
      // The bot stops at once: tokens gone (restoring means connecting the page again), channels off.
      await tx.channel.updateMany({
        where: { workspaceId: { in: workspaceIds }, type: { in: ["MESSENGER", "INSTAGRAM"] } },
        data: { accessToken: null, isActive: false },
      });
      await tx.workspaceApiKey.updateMany({ where: { workspaceId: { in: workspaceIds }, revokedAt: null }, data: { revokedAt: now } });
      await tx.memberInvite.updateMany({
        where: { workspaceId: { in: workspaceIds }, acceptedAt: null, revokedAt: null },
        data: { revokedAt: now },
      });
      // Moderators lose access now; on their next visit they can start their own business.
      const removed = await tx.membership.deleteMany({ where: { workspaceId: { in: workspaceIds }, userId: { not: userId } } });
      await tx.conversation.updateMany({ where: { workspaceId: { in: workspaceIds } }, data: { assignedToId: null } });
      removedMembers = removed.count;
      await tx.pushSubscription.deleteMany({ where: { workspaceId: { in: workspaceIds } } });
    }
    // Teams this user moderates (or co-owns): just leave them, and their chats there become unassigned.
    await tx.conversation.updateMany({ where: { assignedToId: userId, workspaceId: { notIn: workspaceIds } }, data: { assignedToId: null } });
    await tx.membership.deleteMany({ where: { userId, workspaceId: { notIn: workspaceIds } } });
    await tx.pushSubscription.deleteMany({ where: { userId } });
    await tx.user.update({ where: { id: userId }, data: { status: "DELETION_PENDING", deletionRequestedAt: now } });
    return { workspaceIds, removedMembers };
  }, TEAM_TX_OPTIONS);
  for (const workspaceId of result.workspaceIds) {
    await logActivity({ workspaceId, actorUserId: userId, action: "account.delete", summary: `${result.removedMembers}` });
  }
  return result;
}

/** Undo a pending deletion. The caller checks who may restore (the user within 7 days, support until the purge). */
export async function restoreAccount(userId: string): Promise<{ workspaceId: string | null }> {
  const workspaceId = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { status: true } });
    if (user?.status !== "DELETION_PENDING") return null;
    await tx.user.update({ where: { id: userId }, data: { status: "ACTIVE", deletionRequestedAt: null } });
    const owned = await tx.membership.findMany({
      where: { userId, role: "OWNER", workspace: { deletedAt: null, deletionRequestedAt: { not: null } } },
      select: { workspaceId: true },
      orderBy: { createdAt: "asc" },
    });
    const ids = owned.map((m) => m.workspaceId);
    if (ids.length) await tx.workspace.updateMany({ where: { id: { in: ids } }, data: { deletionRequestedAt: null } });
    return ids[0] ?? null;
  }, TEAM_TX_OPTIONS);
  if (workspaceId) await logActivity({ workspaceId, actorUserId: userId, action: "account.restore", summary: "" });
  return { workspaceId };
}

/** Remove a pending-deletion account's business data for good. Safe to run twice. */
export async function purgeUser(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { status: true } });
  if (user?.status !== "DELETION_PENDING") return false;

  const workspaceIds = (
    await prisma.membership.findMany({
      where: { userId, role: "OWNER", workspace: { deletionRequestedAt: { not: null }, deletedAt: null } },
      select: { workspaceId: true },
    })
  ).map((m) => m.workspaceId);

  const now = new Date();
  await prisma.$transaction(
    async (tx) => {
      if (workspaceIds.length) {
        const where = { workspaceId: { in: workspaceIds } };
        // Customer and business data. Channels cascade to conversations → messages, orders, bookings, comments.
        await tx.creatorResourceDelivery.deleteMany({ where });
        await tx.creatorPostResource.deleteMany({ where });
        await tx.comment.deleteMany({ where });
        await tx.orderItem.deleteMany({ where: { order: where } });
        await tx.order.deleteMany({ where });
        await tx.booking.deleteMany({ where });
        await tx.message.deleteMany({ where });
        await tx.conversation.deleteMany({ where });
        await tx.channel.deleteMany({ where });
        await tx.product.deleteMany({ where });
        await tx.service.deleteMany({ where });
        await tx.aiTrainingRule.deleteMany({ where });
        await tx.workspaceApiKey.deleteMany({ where });
        await tx.memberInvite.deleteMany({ where });
        await tx.activityLog.deleteMany({ where });
        await tx.announcementRead.deleteMany({ where });
        await tx.notification.deleteMany({ where });
        await tx.pushSubscription.deleteMany({ where });
        await tx.supportThread.deleteMany({ where });
        await tx.membership.deleteMany({ where });
        // Kept on purpose: CreditTransaction, CreditTopupRequest and CreditOrder (financial records).
        await tx.workspace.updateMany({
          where: { id: { in: workspaceIds } },
          data: {
            name: "Deleted business",
            logoUrl: null,
            businessDescription: null,
            serviceMode: null,
            serviceArea: null,
            serviceHours: null,
            returnPolicy: null,
            paymentPolicy: null,
            supportPhone: null,
            fallbackMessage: null,
            aiInstructions: null,
            commentReplyTemplate: null,
            orderChangeHandoffMessage: null,
            deliveryOfferTitle: null,
            aiEnabled: false,
            deletedAt: now,
          },
        });
      }
      await tx.membership.deleteMany({ where: { userId } });
      await tx.passwordResetToken.deleteMany({ where: { userId } });
      await tx.emailVerificationToken.deleteMany({ where: { userId } });
      await tx.pushSubscription.deleteMany({ where: { userId } });
      // The row stays (ledger rows point at it) but nothing personal is left. The free-credit claim
      // lives in FreeCreditClaim, keyed by the email, and is not touched.
      await tx.user.update({
        where: { id: userId },
        data: {
          email: `deleted-${userId}@deleted.invalid`,
          name: "Deleted user",
          passwordHash: null,
          googleId: null,
          image: null,
          status: "DELETED",
          deletedAt: now,
        },
      });
    },
    { timeout: 60_000, maxWait: 10_000 },
  );
  return true;
}

/** Purge every account whose deletion is older than ACCOUNT_PURGE_DAYS. Returns how many were purged. */
export async function purgeExpiredAccounts(limit = 50): Promise<number> {
  const cutoff = new Date(Date.now() - ACCOUNT_PURGE_DAYS * 86_400_000);
  const due = await prisma.user.findMany({
    where: { status: "DELETION_PENDING", deletionRequestedAt: { lte: cutoff } },
    select: { id: true },
    take: limit,
  });
  let purged = 0;
  for (const { id } of due) {
    try {
      if (await purgeUser(id)) purged++;
    } catch (error) {
      console.error("[account-deletion] purge failed for", id, error);
    }
  }
  return purged;
}
