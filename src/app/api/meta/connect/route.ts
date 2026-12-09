import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { getActiveWorkspaceIdForUser, getCurrentUser, storeMetaOAuthState } from "@/lib/auth";
import { createMetaAuthorizationUrl } from "@/lib/meta";
import { randomToken } from "@/lib/tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toChannels(error: string) {
  return NextResponse.redirect(new URL(`/dashboard/channels?error=${encodeURIComponent(error)}`, env.appUrl));
}

/**
 * Starts 1-Click Facebook & Instagram OAuth:
 * verifies the logged-in merchant + active workspace, stores signed CSRF state,
 * and redirects to the Facebook OAuth dialog.
 */
export async function GET() {
  if (!env.metaOAuthEnabled) {
    return toChannels("meta_not_configured");
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", env.appUrl));
  }

  const workspaceId = await getActiveWorkspaceIdForUser(user.id);
  if (!workspaceId) {
    return toChannels("no_workspace");
  }

  const state = randomToken(24);
  await storeMetaOAuthState(state, workspaceId, user.id);
  return NextResponse.redirect(createMetaAuthorizationUrl(state));
}
