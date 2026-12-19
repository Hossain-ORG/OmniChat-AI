"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  clearPendingInvite,
  getCurrentUser,
  LIVE_MEMBERSHIP,
  requireOwnerAction,
  requireUser,
  setActiveWorkspace,
} from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { idSchema } from "@/lib/validations/common";
import { MAX_INVITES_PER_DAY, MODULES, PERMISSION_VALUES, INVITE_TTL_DAYS, normalizePermissions } from "@/lib/permissions";
import {
  InviteError,
  acceptInvite,
  findInviteByToken,
  inviteLink,
  inviteState,
  moderatorLimit,
  moderatorSeatsUsed,
  newInviteToken,
  normalizeEmail,
  TEAM_TX_OPTIONS,
} from "@/lib/team";
import { emailLang, sendEmail, teamInviteEmail } from "@/lib/email";
import { sendTeamJoinedNotification } from "@/lib/notifications";
import { logActivity } from "@/lib/activity";
import { WORKSPACE_LIMIT_BN, WORKSPACE_LIMIT_EN } from "@/lib/account-lifecycle";

/*
 * Team / moderators. Every team-management action is OWNER only (requireOwnerAction).
 * acceptInviteAction and switchWorkspaceAction are for any signed-in user and check membership themselves.
 */

const permissionsSchema = z
  .array(z.enum(PERMISSION_VALUES))
  .min(1)
  .max(PERMISSION_VALUES.length);

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  permissions: permissionsSchema,
});

const updateSchema = z.object({ membershipId: idSchema, permissions: permissionsSchema });
const memberIdSchema = z.object({ membershipId: idSchema });
const inviteIdSchema = z.object({ inviteId: idSchema });
const transferSchema = z.object({ membershipId: idSchema, confirmName: z.string().trim().min(1).max(120) });

async function sendInviteEmail(params: { to: string; inviterName: string; workspaceName: string; token: string }) {
  // Someone who already has an account gets it in their language; a new person in the default (Bangla).
  const invitee = await prisma.user.findUnique({ where: { email: params.to }, select: { uiLanguage: true } });
  const mail = teamInviteEmail({
    lang: emailLang(invitee?.uiLanguage),
    inviterName: params.inviterName,
    workspaceName: params.workspaceName,
    link: inviteLink(params.token),
    days: INVITE_TTL_DAYS,
  });
  return sendEmail({ to: params.to, ...mail, refId: params.token.slice(0, 12) });
}

export async function inviteModeratorAction(input: unknown): Promise<ActionResult<{ link: string; emailed: boolean }>> {
  const [guard, lang] = await Promise.all([requireOwnerAction(), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(inviteSchema, input);
  if (!v.success) return v.result;
  const email = normalizeEmail(v.data.email);
  const permissions = normalizePermissions(v.data.permissions);

  if (email === normalizeEmail(user.email)) {
    return fail(bn ? "নিজেকে ইনভাইট করা যাবে না।" : "You can't invite yourself.");
  }
  const already = await prisma.membership.findFirst({
    where: { workspaceId: workspace.id, user: { email: { equals: email, mode: "insensitive" } } },
    select: { id: true },
  });
  if (already) return fail(bn ? "এই ইমেইলের মানুষটি আগেই টিমে আছেন।" : "This person is already on the team.");

  const sinceDay = new Date(Date.now() - 86_400_000);
  const recent = await prisma.memberInvite.count({ where: { workspaceId: workspace.id, createdAt: { gt: sinceDay } } });
  if (recent >= MAX_INVITES_PER_DAY) {
    return fail(bn ? "আজ অনেকগুলো ইনভাইট পাঠানো হয়েছে। কাল আবার চেষ্টা করুন।" : "Too many invites today. Try again tomorrow.");
  }

  const limit = await moderatorLimit(workspace.id);
  const { token, tokenHash, expiresAt } = newInviteToken();
  try {
    await prisma.$transaction(async (tx) => {
      // A new invite to the same email replaces the old pending one (and frees its seat).
      await tx.memberInvite.updateMany({
        where: { workspaceId: workspace.id, email, acceptedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if ((await moderatorSeatsUsed(workspace.id, tx)) >= limit) throw new InviteError("full", "full");
      await tx.memberInvite.create({
        data: { workspaceId: workspace.id, email, permissions, tokenHash, invitedById: user.id, expiresAt },
      });
    }, TEAM_TX_OPTIONS);
  } catch (error) {
    if (error instanceof InviteError && error.code === "full") {
      return fail(
        bn
          ? `সর্বোচ্চ ${localDigits(limit, lang)} জন মডারেটর রাখা যায়। কাউকে সরিয়ে বা পেন্ডিং ইনভাইট বাতিল করে আবার চেষ্টা করুন।`
          : `You can have at most ${limit} moderators. Remove someone or revoke a pending invite first.`,
      );
    }
    throw error;
  }

  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "team.invite", summary: `${email} · ${permissions.join(", ")}` });
  const emailed = await sendInviteEmail({ to: email, inviterName: user.name, workspaceName: workspace.name, token });
  revalidatePath("/dashboard/team");
  return {
    ok: true,
    message: bn ? "ইনভাইট তৈরি হয়েছে। লিংকটি কপি করে পাঠিয়ে দিন।" : "Invite created. Copy the link and send it.",
    data: { link: inviteLink(token), emailed },
  };
}

export async function updateModeratorAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireOwnerAction(), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(updateSchema, input);
  if (!v.success) return v.result;

  const updated = await prisma.membership.updateMany({
    where: { id: v.data.membershipId, workspaceId: workspace.id, role: { not: "OWNER" } },
    data: { permissions: normalizePermissions(v.data.permissions) },
  });
  if (updated.count === 0) return fail(bn ? "মডারেটর পাওয়া যায়নি।" : "Moderator not found.");
  const target = await prisma.membership.findUnique({ where: { id: v.data.membershipId }, select: { user: { select: { name: true } } } });
  await logActivity({
    workspaceId: workspace.id,
    actorUserId: user.id,
    action: "team.update",
    summary: `${target?.user.name ?? ""} · ${normalizePermissions(v.data.permissions).join(", ")}`,
    targetType: "membership",
    targetId: v.data.membershipId,
  });
  revalidatePath("/dashboard/team");
  return { ok: true, message: bn ? "অনুমতি আপডেট হয়েছে" : "Access updated" };
}

export async function removeModeratorAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireOwnerAction(), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(memberIdSchema, input);
  if (!v.success) return v.result;

  // OWNER rows can never be removed here, so the last owner is always kept.
  const member = await prisma.membership.findFirst({
    where: { id: v.data.membershipId, workspaceId: workspace.id, role: { not: "OWNER" } },
    select: { id: true, userId: true, user: { select: { name: true } } },
  });
  if (!member) return fail(bn ? "মডারেটর পাওয়া যায়নি।" : "Moderator not found.");

  await prisma.$transaction([
    prisma.membership.delete({ where: { id: member.id } }),
    // Their browsers stop getting this workspace's push notifications.
    prisma.pushSubscription.deleteMany({ where: { workspaceId: workspace.id, userId: member.userId } }),
    // Their chats go back to "unassigned" so someone else picks them up.
    prisma.conversation.updateMany({ where: { workspaceId: workspace.id, assignedToId: member.userId }, data: { assignedToId: null } }),
  ]);
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "team.remove", summary: member.user.name, targetType: "user", targetId: member.userId });
  revalidatePath("/dashboard/team");
  return { ok: true, message: bn ? "মডারেটর সরানো হয়েছে" : "Moderator removed" };
}


/**
 * Owner: hand the business over to one of the moderators. The moderator becomes the OWNER;
 * the current owner stays on the team as a moderator with full access to every module.
 * The owner must type the business name to confirm.
 */
export async function transferOwnershipAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireOwnerAction(), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user, membership } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(transferSchema, input);
  if (!v.success) return v.result;

  if (v.data.confirmName.toLowerCase() !== workspace.name.trim().toLowerCase()) {
    const msg = bn ? "ব্যবসার নাম মেলেনি।" : "The business name doesn't match.";
    return { ok: false, message: msg, fieldErrors: { confirmName: [msg] } };
  }

  const target = await prisma.membership.findFirst({
    where: { id: v.data.membershipId, workspaceId: workspace.id, role: { not: "OWNER" } },
    select: { id: true, userId: true, user: { select: { name: true, email: true } } },
  });
  if (!target) return fail(bn ? "মডারেটর পাওয়া যায়নি।" : "Moderator not found.");

  try {
    await prisma.$transaction(async (tx) => {
      // Re-check inside the transaction: the caller must still be this workspace's owner.
      const me = await tx.membership.findFirst({ where: { id: membership.id, workspaceId: workspace.id, role: "OWNER" }, select: { id: true } });
      if (!me) throw new Error("not_owner");
      await tx.membership.update({ where: { id: target.id }, data: { role: "OWNER", permissions: [] } });
      await tx.membership.update({ where: { id: me.id }, data: { role: "MODERATOR", permissions: [...MODULES] } });
    }, TEAM_TX_OPTIONS);
  } catch (err) {
    if (err instanceof Error && err.message === "not_owner") {
      return fail(bn ? "আপনি আর এই ব্যবসার মালিক নন।" : "You are no longer the owner of this business.");
    }
    throw err;
  }

  await logActivity({
    workspaceId: workspace.id,
    actorUserId: user.id,
    action: "team.transfer",
    summary: `${user.email} → ${target.user.email}`,
    targetType: "user",
    targetId: target.userId,
  });
  revalidatePath("/dashboard", "layout");
  return {
    ok: true,
    message: bn ? `মালিকানা ${target.user.name || target.user.email}-কে দেওয়া হয়েছে` : `Ownership transferred to ${target.user.name || target.user.email}`,
  };
}

/** A fresh link for a pending invite (only the hash is stored, so the old link can't be shown again). */
export async function renewInviteAction(input: unknown): Promise<ActionResult<{ link: string; emailed: boolean }>> {
  const [guard, lang] = await Promise.all([requireOwnerAction(), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(inviteIdSchema, input);
  if (!v.success) return v.result;

  const invite = await prisma.memberInvite.findFirst({
    where: { id: v.data.inviteId, workspaceId: workspace.id, acceptedAt: null, revokedAt: null },
  });
  if (!invite) return fail(bn ? "ইনভাইট পাওয়া যায়নি।" : "Invite not found.");

  // An expired invite no longer holds a seat: renewing it must fit under the limit again.
  const limit = await moderatorLimit(workspace.id);
  if (invite.expiresAt <= new Date() && (await moderatorSeatsUsed(workspace.id)) >= limit) {
    return fail(
      bn ? `সর্বোচ্চ ${localDigits(limit, lang)} জন মডারেটর রাখা যায়।` : `You can have at most ${limit} moderators.`,
    );
  }

  const { token, tokenHash, expiresAt } = newInviteToken();
  await prisma.memberInvite.update({ where: { id: invite.id }, data: { tokenHash, expiresAt } });
  const emailed = await sendInviteEmail({ to: invite.email, inviterName: user.name, workspaceName: workspace.name, token });
  revalidatePath("/dashboard/team");
  return {
    ok: true,
    message: bn ? "নতুন লিংক তৈরি হয়েছে। আগের লিংক আর কাজ করবে না।" : "New link created. The old link no longer works.",
    data: { link: inviteLink(token), emailed },
  };
}

export async function revokeInviteAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireOwnerAction(), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(inviteIdSchema, input);
  if (!v.success) return v.result;

  const revoked = await prisma.memberInvite.updateMany({
    where: { id: v.data.inviteId, workspaceId: workspace.id, acceptedAt: null, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (revoked.count === 0) return fail(bn ? "ইনভাইট পাওয়া যায়নি।" : "Invite not found.");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "team.revoke", summary: v.data.inviteId, targetType: "invite", targetId: v.data.inviteId });
  revalidatePath("/dashboard/team");
  return { ok: true, message: bn ? "ইনভাইট বাতিল হয়েছে" : "Invite revoked" };
}

// ---------------------------------------------------------------------------
// Any signed-in user
// ---------------------------------------------------------------------------

const tokenSchema = z.object({ token: z.string().min(10).max(200) });

export async function acceptInviteAction(input: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  const [user, lang] = await Promise.all([requireUser(), getLang()]);
  const bn = lang === "bn";
  const v = validate(tokenSchema, input);
  if (!v.success) return fail(bn ? "ইনভাইট লিংকটি সঠিক নয়।" : "This invite link is not valid.");

  const invite = await findInviteByToken(v.data.token);
  if (!invite || inviteState(invite) !== "valid") {
    return fail(bn ? "ইনভাইটের মেয়াদ শেষ, বাতিল বা আগেই ব্যবহার হয়েছে।" : "This invite expired, was revoked or was already used.");
  }

  try {
    const { workspaceId } = await prisma.$transaction((tx) => acceptInvite(tx, invite.id, user), TEAM_TX_OPTIONS);
    await setActiveWorkspace(workspaceId);
  } catch (error) {
    if (error instanceof InviteError) {
      const msg: Record<InviteError["code"], [string, string]> = {
        invalid: ["ইনভাইটের মেয়াদ শেষ, বাতিল বা আগেই ব্যবহার হয়েছে।", "This invite expired, was revoked or was already used."],
        email_mismatch: ["এই ইনভাইট অন্য ইমেইলের জন্য।", "This invite is for a different email."],
        already_member: ["আপনি আগেই এই টিমে আছেন।", "You are already on this team."],
        full: ["এই টিমে আর জায়গা নেই। মালিকের সাথে যোগাযোগ করুন।", "This team is full. Contact the owner."],
        limit: [WORKSPACE_LIMIT_BN, WORKSPACE_LIMIT_EN],
      };
      if (error.code === "already_member") {
        await setActiveWorkspace(invite.workspaceId);
        await clearPendingInvite();
        return { ok: true, message: bn ? msg.already_member[0] : msg.already_member[1], data: { redirectTo: "/dashboard" } };
      }
      return fail(bn ? msg[error.code][0] : msg[error.code][1]);
    }
    throw error;
  }
  await clearPendingInvite();
  await sendTeamJoinedNotification({ workspaceId: invite.workspaceId, memberName: user.name });
  await logActivity({ workspaceId: invite.workspaceId, actorUserId: user.id, action: "team.join", summary: user.email });
  return {
    ok: true,
    message: bn ? `স্বাগতম! আপনি এখন ${invite.workspace.name}-এর মডারেটর।` : `Welcome! You are now a moderator of ${invite.workspace.name}.`,
    data: { redirectTo: "/dashboard" },
  };
}

const switchSchema = z.object({ workspaceId: idSchema });

/** Header workspace switcher: only to a workspace the user belongs to. */
export async function switchWorkspaceAction(input: unknown): Promise<ActionResult<{ workspaceId: string }>> {
  const [user, lang] = await Promise.all([getCurrentUser(), getLang()]);
  const bn = lang === "bn";
  if (!user) return fail(bn ? "আবার লগইন করুন।" : "Please sign in again.");
  const v = validate(switchSchema, input);
  if (!v.success) return v.result;

  const member = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: user.id, workspaceId: v.data.workspaceId } },
    select: { workspaceId: true, workspace: { select: { name: true } } },
  });
  if (!member) return fail(bn ? "এই ব্যবসায় আপনার অ্যাক্সেস নেই।" : "You don't have access to this business.");
  await setActiveWorkspace(member.workspaceId);
  revalidatePath("/dashboard", "layout");
  return {
    ok: true,
    message: bn ? `${member.workspace.name}-এ সুইচ করা হয়েছে` : `Switched to ${member.workspace.name}`,
    data: { workspaceId: member.workspaceId },
  };
}

/** A moderator leaving a team on their own. Owners can't leave. */
export async function leaveWorkspaceAction(input: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  const [user, lang] = await Promise.all([requireUser(), getLang()]);
  const bn = lang === "bn";
  const v = validate(switchSchema, input);
  if (!v.success) return v.result;
  const removed = await prisma.membership.deleteMany({
    where: { userId: user.id, workspaceId: v.data.workspaceId, role: { not: "OWNER" } },
  });
  if (removed.count === 0) return fail(bn ? "এই টিম ছাড়া যাবে না।" : "You can't leave this team.");
  await prisma.pushSubscription.deleteMany({ where: { userId: user.id, workspaceId: v.data.workspaceId } });
  await prisma.conversation.updateMany({ where: { workspaceId: v.data.workspaceId, assignedToId: user.id }, data: { assignedToId: null } });
  await logActivity({ workspaceId: v.data.workspaceId, actorUserId: user.id, action: "team.leave", summary: user.email });
  // No business left to open: the welcome screen offers to start their own business.
  const left = await prisma.membership.findFirst({ where: { userId: user.id, ...LIVE_MEMBERSHIP }, orderBy: { createdAt: "asc" } });
  if (left) await setActiveWorkspace(left.workspaceId);
  revalidatePath("/dashboard", "layout");
  return {
    ok: true,
    message: bn ? "টিম থেকে বের হয়েছেন" : "You left the team",
    data: { redirectTo: left ? "/dashboard" : "/welcome" },
  };
}
