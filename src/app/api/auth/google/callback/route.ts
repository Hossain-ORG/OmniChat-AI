import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import {
  consumeOAuthState,
  createSession,
  findSuspendedWorkspaceId,
  homePathFor,
  LIVE_MEMBERSHIP,
  clearPendingInvite,
  readPendingInvite,
  setActiveWorkspace,
  setDeletedAccountNotice,
  setSuspendedNotice,
} from "@/lib/auth";
import { findInviteByToken, inviteState, normalizeEmail } from "@/lib/team";
import { joinPendingInviteForEmail, joinWorkspaceByInvite } from "@/lib/team-join";
import { fetchGoogleProfile } from "@/lib/google-oauth";
import { GoogleSignInError, signInWithGoogleProfile } from "@/lib/google-account";
import { prisma } from "@/lib/prisma";
import { googleCallbackQuerySchema } from "@/lib/validations/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toLogin(error: string) {
  return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(error)}`, env.appUrl));
}

export async function GET(req: NextRequest) {
  const parsed = googleCallbackQuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return toLogin("google_invalid_response");
  if ("error" in parsed.data) return toLogin(parsed.data.error === "access_denied" ? "google_cancelled" : "google_failed");

  const verifier = await consumeOAuthState(parsed.data.state);
  if (!verifier) return toLogin("google_state_mismatch");

  try {
    const profile = await fetchGoogleProfile(parsed.data.code, verifier);
    const inviteToken = await readPendingInvite();
    const invite = inviteToken ? await findInviteByToken(inviteToken) : null;
    const validInvite = invite && inviteState(invite) === "valid" ? invite : null;
    // Only an invite they actually opened (the cookie) counts. A pending invite that merely exists for
    // this email does not: it may have been sent by mistake, and they may be here for their own business.
    const { user, isNew } = await signInWithGoogleProfile(profile, { inviteEmail: validInvite?.email });
    if (user.status === "DELETION_PENDING") {
      await setDeletedAccountNotice(user.id);
      return NextResponse.redirect(new URL("/account-deleted", env.appUrl));
    }
    const suspendedWorkspaceId = await findSuspendedWorkspaceId(user);
    if (suspendedWorkspaceId) {
      await setSuspendedNotice(suspendedWorkspaceId);
      return NextResponse.redirect(new URL("/login?suspended=1", env.appUrl));
    }
    await createSession(user.id);

    const membership = await prisma.membership.findFirst({ where: { userId: user.id, ...LIVE_MEMBERSHIP }, orderBy: { createdAt: "asc" } });
    if (membership) await setActiveWorkspace(membership.workspaceId);
    else if (!validInvite && !isNew) {
      // An existing account with no business is one that signed up from an invite and never confirmed
      // the email. Google proves the email now, so finish that join.
      const joined = await joinPendingInviteForEmail(user);
      if (joined) {
        await setActiveWorkspace(joined);
        return NextResponse.redirect(new URL("/dashboard", env.appUrl));
      }
    }

    // Google has already verified this email, so an invite for it is accepted right away.
    if (validInvite && normalizeEmail(validInvite.email) === normalizeEmail(user.email)) {
      const already = await prisma.membership.findUnique({
        where: { userId_workspaceId: { userId: user.id, workspaceId: validInvite.workspaceId } },
        select: { id: true },
      });
      const joined = already ? { ok: true as const } : await joinWorkspaceByInvite(validInvite.id, user);
      // Already in a business (one email = one workspace): the invite page explains once; don't keep the invite.
      if (!joined.ok && joined.code === "limit") await clearPendingInvite();
      if (joined.ok) {
        await clearPendingInvite();
        await setActiveWorkspace(validInvite.workspaceId);
        return NextResponse.redirect(new URL("/dashboard", env.appUrl));
      }
    }
    // Wrong Google account, or the invite failed (full / no longer valid): the invite page explains.
    if (inviteToken) return NextResponse.redirect(new URL(`/invite/${encodeURIComponent(inviteToken)}`, env.appUrl));
    return NextResponse.redirect(new URL(await homePathFor(user), env.appUrl));
  } catch (error) {
    if (error instanceof GoogleSignInError) return toLogin("google_email_unverified");
    console.error("[google-oauth] callback failed:", error);
    return toLogin("google_failed");
  }
}
