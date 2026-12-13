import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { consumeOAuthState, createSession, findSuspendedWorkspaceId, homePathFor, setActiveWorkspace, setSuspendedNotice } from "@/lib/auth";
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
    const { user } = await signInWithGoogleProfile(profile);
    const suspendedWorkspaceId = await findSuspendedWorkspaceId(user);
    if (suspendedWorkspaceId) {
      await setSuspendedNotice(suspendedWorkspaceId);
      return NextResponse.redirect(new URL("/login?suspended=1", env.appUrl));
    }
    await createSession(user.id);

    const membership = await prisma.membership.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
    if (membership) await setActiveWorkspace(membership.workspaceId);

    const home = await homePathFor(user);
    return home ? NextResponse.redirect(new URL(home, env.appUrl)) : toLogin("no_workspace");
  } catch (error) {
    if (error instanceof GoogleSignInError) return toLogin("google_email_unverified");
    console.error("[google-oauth] callback failed:", error);
    return toLogin("google_failed");
  }
}
