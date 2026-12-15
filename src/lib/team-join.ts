import { prisma } from "@/lib/prisma";
import { InviteError, TEAM_TX_OPTIONS, acceptInvite, normalizeEmail } from "@/lib/team";
import { sendTeamJoinedNotification } from "@/lib/notifications";
import { logActivity } from "@/lib/activity";

type JoiningUser = { id: string; email: string; name: string };

/**
 * Accept one invite for a user whose email is proven (confirmed by link, or by Google).
 * Never call this for an unconfirmed email/password account.
 */
export async function joinWorkspaceByInvite(
  inviteId: string,
  user: JoiningUser,
): Promise<{ ok: true; workspaceId: string } | { ok: false; code: InviteError["code"] }> {
  try {
    const { workspaceId } = await prisma.$transaction((tx) => acceptInvite(tx, inviteId, user), TEAM_TX_OPTIONS);
    await sendTeamJoinedNotification({ workspaceId, memberName: user.name });
    await logActivity({ workspaceId, actorUserId: user.id, action: "team.join", summary: user.email });
    return { ok: true, workspaceId };
  } catch (error) {
    if (error instanceof InviteError) return { ok: false, code: error.code };
    throw error;
  }
}

/**
 * A confirmed user with no workspace who signed up from an invite: join the newest still-valid
 * invite for their email. Returns the workspace id, or null when there is none (or it's full).
 */
export async function joinPendingInviteForEmail(user: JoiningUser): Promise<string | null> {
  const invite = await prisma.memberInvite.findFirst({
    where: { email: normalizeEmail(user.email), acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!invite) return null;
  const result = await joinWorkspaceByInvite(invite.id, user);
  return result.ok ? result.workspaceId : null;
}
