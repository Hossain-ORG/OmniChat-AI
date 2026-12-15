import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { setPendingInvite } from "@/lib/auth";
import { findInviteByToken, inviteState } from "@/lib/team";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Remember the invite (signed cookie) and continue to login, sign-up or Google sign-in.
 * After signing in, the user lands back on /invite/<token> to accept it.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await findInviteByToken(token);
  if (!invite || inviteState(invite) !== "valid") {
    return NextResponse.redirect(new URL(`/invite/${encodeURIComponent(token)}`, env.appUrl));
  }
  await setPendingInvite(token);
  const to = req.nextUrl.searchParams.get("to");
  const target = to === "google" ? "/api/auth/google" : to === "register" ? "/register" : "/login";
  return NextResponse.redirect(new URL(target, env.appUrl));
}
