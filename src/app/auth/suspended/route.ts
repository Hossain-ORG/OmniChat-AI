import { NextResponse } from "next/server";
import { destroySession, getSessionState, setSuspendedNotice } from "@/lib/auth";
import { env } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Signs out a session whose workspace was suspended and sends the user to the login page with the explanation. */
export async function GET() {
  const { suspendedWorkspaceId } = await getSessionState();
  if (!suspendedWorkspaceId) return NextResponse.redirect(new URL("/login", env.appUrl));
  await setSuspendedNotice(suspendedWorkspaceId);
  await destroySession();
  return NextResponse.redirect(new URL("/login?suspended=1", env.appUrl));
}
