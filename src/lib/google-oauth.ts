import { createHash, randomBytes } from "node:crypto";
import { env } from "@/lib/env";
import {
  googleTokenResponseSchema,
  googleUserInfoSchema,
  type GoogleUserInfo,
} from "@/lib/validations/auth";

const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo";

export interface OAuthStart {
  url: string;
  state: string;
  codeVerifier: string;
}

/** Build the Google consent URL (authorization code flow with PKCE S256). */
export function createGoogleAuthorization(): OAuthStart {
  const clientId = env.googleClientId;
  if (!clientId) throw new Error("GOOGLE_CLIENT_ID is not configured");
  const state = randomBytes(24).toString("base64url");
  const codeVerifier = randomBytes(48).toString("base64url");
  const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");

  const url = new URL(AUTH_ENDPOINT);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", env.googleRedirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");
  url.searchParams.set("access_type", "online");
  return { url: url.toString(), state, codeVerifier };
}

/** Exchange the authorization code and fetch the verified Google profile. */
export async function fetchGoogleProfile(code: string, codeVerifier: string): Promise<GoogleUserInfo> {
  const clientId = env.googleClientId;
  const clientSecret = env.googleClientSecret;
  if (!clientId || !clientSecret) throw new Error("Google OAuth is not configured");

  const tokenRes = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: env.googleRedirectUri,
      grant_type: "authorization_code",
      code_verifier: codeVerifier,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const tokenJson: unknown = await tokenRes.json().catch(() => null);
  if (!tokenRes.ok) throw new Error(`Google token exchange failed (${tokenRes.status})`);
  const token = googleTokenResponseSchema.parse(tokenJson);

  const profileRes = await fetch(USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${token.access_token}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!profileRes.ok) throw new Error(`Google userinfo failed (${profileRes.status})`);
  return googleUserInfoSchema.parse(await profileRes.json());
}
