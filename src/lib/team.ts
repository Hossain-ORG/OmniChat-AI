import { createHash, randomBytes } from "node:crypto";
import type { MemberInvite, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { FREE_PLAN_MAX_MODERATORS_DEFAULT, INVITE_TTL_DAYS, normalizePermissions } from "@/lib/permissions";
import { workspaceLimitFor } from "@/lib/account-lifecycle";

/** Server-only helpers for team invites. Only the SHA-256 of an invite token is ever stored. */

/** Interactive transactions here make several round trips; the 5 s default is too tight for a far-away database. */
export const TEAM_TX_OPTIONS = { timeout: 20_000, maxWait: 10_000 } as const;

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newInviteToken(): { token: string; tokenHash: string; expiresAt: Date } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashInviteToken(token), expiresAt: new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000) };
}

export function inviteLink(token: string): string {
  return new URL(`/invite/${token}`, env.appUrl).toString();
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export type InviteState = "valid" | "expired" | "revoked" | "accepted" | "missing";

export function inviteState(invite: Pick<MemberInvite, "expiresAt" | "acceptedAt" | "revokedAt"> | null, now = new Date()): InviteState {
  if (!invite) return "missing";
  if (invite.acceptedAt) return "accepted";
  if (invite.revokedAt) return "revoked";
  if (invite.expiresAt <= now) return "expired";
  return "valid";
}

export async function findInviteByToken(token: string) {
  if (!token || token.length > 200) return null;
  return prisma.memberInvite.findUnique({
    where: { tokenHash: hashInviteToken(token) },
    include: { workspace: { select: { id: true, name: true, logoUrl: true, status: true } }, invitedBy: { select: { name: true } } },
  });
}

/** Free plan moderator limit, set by the super admin in Settings. */
export async function freePlanModeratorLimit(db: Prisma.TransactionClient = prisma): Promise<number> {
  const s = await db.platformBillingSetting.findUnique({ where: { id: "default" }, select: { freePlanMaxModerators: true } });
  return s?.freePlanMaxModerators ?? FREE_PLAN_MAX_MODERATORS_DEFAULT;
}

/** This workspace's moderator cap: a super-admin override for this workspace, else the free plan limit. */
export async function moderatorLimit(workspaceId: string, db: Prisma.TransactionClient = prisma): Promise<number> {
  const ws = await db.workspace.findUnique({ where: { id: workspaceId }, select: { maxModerators: true } });
  return ws?.maxModerators ?? freePlanModeratorLimit(db);
}

/** Moderators + pending (unexpired) invites: the number that counts against moderatorLimit(). */

export async function moderatorSeatsUsed(workspaceId: string, db: Prisma.TransactionClient = prisma): Promise<number> {
  const [members, invites] = await Promise.all([
    db.membership.count({ where: { workspaceId, role: { not: "OWNER" } } }),
    db.memberInvite.count({
      where: { workspaceId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
    }),
  ]);
  return members + invites;
}

export class InviteError extends Error {
  constructor(
    public readonly code: "invalid" | "email_mismatch" | "already_member" | "full" | "limit",
    message: string,
  ) {
    super(message);
  }
}

/** Workspaces that count against the user's limit: every one they are in that isn't being deleted. */
export async function liveWorkspaceCount(userId: string, db: Prisma.TransactionClient = prisma): Promise<number> {
  return db.membership.count({ where: { userId, workspace: { deletionRequestedAt: null, deletedAt: null } } });
}

/** Whether this account may join or open one more workspace (one per email unless an admin raised it). */
export async function canAddWorkspace(userId: string, db: Prisma.TransactionClient = prisma): Promise<boolean> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { maxWorkspaces: true } });
  if (!user) return false;
  return (await liveWorkspaceCount(userId, db)) < workspaceLimitFor(user);
}

/**
 * Turn a valid invite into a MODERATOR membership for `user`. The account email must match the invite.
 * Runs in the caller's transaction; claims the invite atomically so it can be used only once.
 */
export async function acceptInvite(
  tx: Prisma.TransactionClient,
  inviteId: string,
  user: { id: string; email: string },
): Promise<{ workspaceId: string }> {
  const invite = await tx.memberInvite.findUnique({ where: { id: inviteId } });
  if (!invite || inviteState(invite) !== "valid") throw new InviteError("invalid", "invalid");
  if (normalizeEmail(invite.email) !== normalizeEmail(user.email)) throw new InviteError("email_mismatch", "email_mismatch");

  const existing = await tx.membership.findUnique({
    where: { userId_workspaceId: { userId: user.id, workspaceId: invite.workspaceId } },
    select: { id: true },
  });
  if (existing) throw new InviteError("already_member", "already_member");
  // One email = one workspace: an owner (or a moderator elsewhere) must use another email to join.
  if (!(await canAddWorkspace(user.id, tx))) throw new InviteError("limit", "limit");

  const claimed = await tx.memberInvite.updateMany({
    where: { id: invite.id, acceptedAt: null, revokedAt: null },
    data: { acceptedAt: new Date() },
  });
  if (claimed.count === 0) throw new InviteError("invalid", "invalid");

  // This invite already holds a seat, so the count (now without it) must stay under the limit.
  const [used, limit] = await Promise.all([moderatorSeatsUsed(invite.workspaceId, tx), moderatorLimit(invite.workspaceId, tx)]);
  if (used >= limit) throw new InviteError("full", "full");

  await tx.membership.create({
    data: {
      userId: user.id,
      workspaceId: invite.workspaceId,
      role: "MODERATOR",
      permissions: normalizePermissions(invite.permissions),
      invitedById: invite.invitedById,
    },
  });
  return { workspaceId: invite.workspaceId };
}
