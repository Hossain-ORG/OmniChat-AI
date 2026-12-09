import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { storeOAuthState } from "@/lib/auth";
import { createGoogleAuthorization } from "@/lib/google-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Starts "Sign in with Google": stores state + PKCE verifier, then redirects to Google. */
export async function GET() {
  if (!env.googleOAuthEnabled) {
    return NextResponse.redirect(new URL("/login?error=google_not_configured", env.appUrl));
  }
  const { url, state, codeVerifier } = createGoogleAuthorization();
  await storeOAuthState(state, codeVerifier);
  return NextResponse.redirect(url);
}
