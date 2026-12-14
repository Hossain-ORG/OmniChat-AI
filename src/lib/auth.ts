import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHmac, timingSafeEqual } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import bcrypt from "bcryptjs";
import type { MembershipRole, User, Workspace } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";

const SESSION_COOKIE = "oc_session";
const WORKSPACE_COOKIE = "oc_workspace";
const OAUTH_COOKIE = "oc_oauth";
const META_OAUTH_COOKIE = "oc_meta_oauth";
const META_PICK_COOKIE = "oc_meta_pick";
const SUSPENDED_COOKIE = "oc_suspended";
const SUSPENDED_NOTICE_SECONDS = 60 * 30;
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14;
const OAUTH_MAX_AGE_SECONDS = 60 * 10;

const cookieBase = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

// ---------------------------------------------------------------------------
// Signed cookie payloads (HMAC-SHA256 with AUTH_SECRET)
// ---------------------------------------------------------------------------

function sign(value: string): string {
  return createHmac("sha256", env.authSecret).update(value).digest("base64url");
}

function encodeSigned(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

function decodeSigned<T extends { exp: number }>(token: string | undefined): T | null {
  if (!token) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const expected = Buffer.from(sign(body));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
    if (typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

interface SessionPayload {
  uid: string;
  exp: number;
  /** Issued-at (ms). Older cookies don't have it; their issue time is derived from exp. */
  iat?: number;
}

interface OAuthPayload {
  state: string;
  verifier: string;
  exp: number;
}

interface MetaOAuthPayload {
  state: string;
  workspaceId: string;
  userId: string;
  exp: number;
}

// ---------------------------------------------------------------------------
// Passwords & sessions
// ---------------------------------------------------------------------------

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSession(userId: string): Promise<void> {
  const store = await cookies();
  const now = Date.now();
  store.set(SESSION_COOKIE, encodeSigned({ uid: userId, iat: now, exp: now + SESSION_MAX_AGE_SECONDS * 1000 }), {
    ...cookieBase,
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  await prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete(WORKSPACE_COOKIE);
}

export async function setActiveWorkspace(workspaceId: string): Promise<void> {
  const store = await cookies();
  store.set(WORKSPACE_COOKIE, workspaceId, { ...cookieBase, maxAge: SESSION_MAX_AGE_SECONDS });
}

// ---------------------------------------------------------------------------
// Google OAuth state (CSRF protection + PKCE verifier), stored in a signed short-lived cookie
// ---------------------------------------------------------------------------

export async function storeOAuthState(state: string, verifier: string): Promise<void> {
  const store = await cookies();
  store.set(OAUTH_COOKIE, encodeSigned({ state, verifier, exp: Date.now() + OAUTH_MAX_AGE_SECONDS * 1000 }), {
    ...cookieBase,
    maxAge: OAUTH_MAX_AGE_SECONDS,
  });
}

/** Returns the PKCE verifier when `state` matches the stored one; always clears the cookie. */
export async function consumeOAuthState(state: string): Promise<string | null> {
  const store = await cookies();
  const payload = decodeSigned<OAuthPayload>(store.get(OAUTH_COOKIE)?.value);
  store.delete(OAUTH_COOKIE);
  if (!payload) return null;
  const a = Buffer.from(payload.state);
  const b = Buffer.from(state);
  return a.length === b.length && timingSafeEqual(a, b) ? payload.verifier : null;
}

// ---------------------------------------------------------------------------
// Meta OAuth state (CSRF protection + workspace binding)
// ---------------------------------------------------------------------------

export async function storeMetaOAuthState(state: string, workspaceId: string, userId: string): Promise<void> {
  const store = await cookies();
  store.set(META_OAUTH_COOKIE, encodeSigned({ state, workspaceId, userId, exp: Date.now() + OAUTH_MAX_AGE_SECONDS * 1000 }), {
    ...cookieBase,
    maxAge: OAUTH_MAX_AGE_SECONDS,
  });
}

export async function consumeMetaOAuthState(state: string): Promise<{ workspaceId: string; userId: string } | null> {
  const store = await cookies();
  const payload = decodeSigned<MetaOAuthPayload>(store.get(META_OAUTH_COOKIE)?.value);
  store.delete(META_OAUTH_COOKIE);
  if (!payload) return null;
  const a = Buffer.from(payload.state);
  const b = Buffer.from(state);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return { workspaceId: payload.workspaceId, userId: payload.userId };
}

export async function getActiveWorkspaceIdForUser(userId: string): Promise<string | null> {
  const store = await cookies();
  const preferredId = store.get(WORKSPACE_COOKIE)?.value;
  const memberships = await prisma.membership.findMany({
    where: { userId },
    select: { workspaceId: true },
    orderBy: { createdAt: "asc" },
  });
  if (memberships.length === 0) return null;
  return (memberships.find((m) => m.workspaceId === preferredId) ?? memberships[0]).workspaceId;
}

/**
 * Browsers silently drop any cookie over ~4 KB, and every Page carries a ~200-char access token, so
 * the signed list is split across numbered cookies (`oc_meta_pick` holds how many pieces there are).
 */
const META_PICK_CHUNK_SIZE = 3500;
const META_PICK_MAX_CHUNKS = 6;

export async function setMetaPickPages(pages: unknown): Promise<boolean> {
  const store = await cookies();
  const compressed = gzipSync(Buffer.from(JSON.stringify(pages), "utf8")).toString("base64url");
  const token = encodeSigned({ d: compressed, exp: Date.now() + OAUTH_MAX_AGE_SECONDS * 1000 });
  const chunks: string[] = [];
  for (let i = 0; i < token.length; i += META_PICK_CHUNK_SIZE) chunks.push(token.slice(i, i + META_PICK_CHUNK_SIZE));
  if (chunks.length > META_PICK_MAX_CHUNKS) return false;

  await clearMetaPickToken();
  const opts = { ...cookieBase, maxAge: OAUTH_MAX_AGE_SECONDS };
  store.set(META_PICK_COOKIE, String(chunks.length), opts);
  chunks.forEach((chunk, i) => store.set(`${META_PICK_COOKIE}_${i}`, chunk, opts));
  return true;
}

export async function getMetaPickPages<T>(): Promise<T | null> {
  const store = await cookies();
  const count = Number(store.get(META_PICK_COOKIE)?.value);
  if (!Number.isInteger(count) || count < 1 || count > META_PICK_MAX_CHUNKS) return null;
  const pieces: string[] = [];
  for (let i = 0; i < count; i++) {
    const piece = store.get(`${META_PICK_COOKIE}_${i}`)?.value;
    if (!piece) return null;
    pieces.push(piece);
  }
  const payload = decodeSigned<{ d: string; exp: number }>(pieces.join(""));
  if (!payload?.d) return null;
  try {
    const json = gunzipSync(Buffer.from(payload.d, "base64url")).toString("utf8");
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

export async function clearMetaPickToken(): Promise<void> {
  const store = await cookies();
  store.delete(META_PICK_COOKIE);
  for (let i = 0; i < META_PICK_MAX_CHUNKS; i++) store.delete(`${META_PICK_COOKIE}_${i}`);
}

// ---------------------------------------------------------------------------
// Current user / workspace / role guards
// ---------------------------------------------------------------------------

/**
 * The workspace that blocks this user from signing in, or null. A non-admin user is blocked when every
 * workspace they belong to is suspended (most merchants have exactly one). Platform admins are never blocked.
 */
function blockingWorkspaceId(
  platformRole: User["platformRole"],
  memberships: { workspace: { id: string; status: Workspace["status"] } }[],
): string | null {
  if (platformRole === "SUPER_ADMIN" || memberships.length === 0) return null;
  return memberships.every((m) => m.workspace.status === "SUSPENDED") ? memberships[0].workspace.id : null;
}

export async function findSuspendedWorkspaceId(user: Pick<User, "id" | "platformRole">): Promise<string | null> {
  const memberships = await prisma.membership.findMany({
    where: { userId: user.id },
    select: { workspace: { select: { id: true, status: true } } },
    orderBy: { createdAt: "asc" },
  });
  return blockingWorkspaceId(user.platformRole, memberships);
}

/** Session cookie → user. `suspendedWorkspaceId` is set when the session is valid but the workspace was suspended. */
export const getSessionState = cache(async (): Promise<{ user: User | null; suspendedWorkspaceId: string | null }> => {
  const none = { user: null, suspendedWorkspaceId: null };
  const store = await cookies();
  const session = decodeSigned<SessionPayload>(store.get(SESSION_COOKIE)?.value);
  if (!session || typeof session.uid !== "string") return none;
  const row = await prisma.user.findUnique({
    where: { id: session.uid },
    include: { memberships: { select: { workspace: { select: { id: true, status: true } } }, orderBy: { createdAt: "asc" } } },
  });
  if (!row) return none;
  const { memberships, ...user } = row;
  // A password reset logs out every session that was issued before it.
  const issuedAt = session.iat ?? session.exp - SESSION_MAX_AGE_SECONDS * 1000;
  if (user.passwordChangedAt && issuedAt < user.passwordChangedAt.getTime()) return none;
  // Email/password sign-ups can't use the app until they click the confirmation link (Google accounts are verified).
  if (!user.emailVerified) return none;
  const suspendedWorkspaceId = blockingWorkspaceId(user.platformRole, memberships);
  return suspendedWorkspaceId ? { user: null, suspendedWorkspaceId } : { user, suspendedWorkspaceId: null };
});

export const getCurrentUser = cache(async (): Promise<User | null> => (await getSessionState()).user);

export async function requireUser(): Promise<User> {
  const { user, suspendedWorkspaceId } = await getSessionState();
  // Suspended: the route handler clears the session (cookies can't be changed while rendering) and explains why.
  if (suspendedWorkspaceId) redirect("/auth/suspended");
  if (!user) redirect("/login");
  return user;
}

/** Remember (briefly, signed) which suspended workspace to explain on the login page. */
export async function setSuspendedNotice(workspaceId: string): Promise<void> {
  const store = await cookies();
  store.set(SUSPENDED_COOKIE, encodeSigned({ wid: workspaceId, exp: Date.now() + SUSPENDED_NOTICE_SECONDS * 1000 }), {
    ...cookieBase,
    maxAge: SUSPENDED_NOTICE_SECONDS,
  });
}

export async function readSuspendedNotice(): Promise<string | null> {
  const store = await cookies();
  return decodeSigned<{ wid: string; exp: number }>(store.get(SUSPENDED_COOKIE)?.value)?.wid ?? null;
}

export function isSuperAdmin(user: Pick<User, "platformRole"> | null | undefined): boolean {
  return user?.platformRole === "SUPER_ADMIN";
}

/** Where to send a user right after signing in (null: the account has no workspace to open). */
export async function homePathFor(user: Pick<User, "id" | "platformRole">): Promise<string | null> {
  const memberships = await prisma.membership.count({ where: { userId: user.id } });
  if (memberships > 0) return "/dashboard";
  return isSuperAdmin(user) ? "/admin" : null;
}

export interface WorkspaceContext {
  user: User;
  workspace: Workspace;
  role: MembershipRole;
}

/**
 * Resolve the active workspace for the logged-in user. Every merchant dashboard query and
 * server action goes through this so data stays tenant-scoped.
 */
export const requireWorkspace = cache(async (): Promise<WorkspaceContext> => {
  const user = await requireUser();
  const store = await cookies();
  const preferredId = store.get(WORKSPACE_COOKIE)?.value;

  const memberships = await prisma.membership.findMany({
    where: { userId: user.id },
    include: { workspace: true },
    orderBy: { createdAt: "asc" },
  });
  if (memberships.length === 0) redirect(isSuperAdmin(user) ? "/admin" : "/login?error=no_workspace");

  const active = memberships.find((m) => m.workspaceId === preferredId) ?? memberships[0];
  return { user, workspace: active.workspace, role: active.role };
});

/** Guard for /admin pages: redirects non-admins away. */
export const requireSuperAdmin = cache(async (): Promise<User> => {
  const user = await requireUser();
  if (!isSuperAdmin(user)) redirect("/dashboard");
  return user;
});

/** Guard for admin server actions: returns the admin user or null (never redirects). */
export async function getSuperAdminOrNull(): Promise<User | null> {
  const user = await getCurrentUser();
  return isSuperAdmin(user) ? user : null;
}
