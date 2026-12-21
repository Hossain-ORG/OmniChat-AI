import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import bcrypt from "bcryptjs";
import type { MembershipRole, User, Workspace } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { DEFAULT_LANG, LANG_COOKIE, isLang } from "@/lib/i18n";
import { fail, type ActionResult } from "@/lib/action-result";
import { canEditModule, hasModule, isOwnerRole, type MemberAccess, type ModuleKey } from "@/lib/permissions";

const SESSION_COOKIE = "oc_session";
const WORKSPACE_COOKIE = "oc_workspace";
const OAUTH_COOKIE = "oc_oauth";
const META_OAUTH_COOKIE = "oc_meta_oauth";
const META_PICK_COOKIE = "oc_meta_pick";
const SUSPENDED_COOKIE = "oc_suspended";
const SUSPENDED_NOTICE_SECONDS = 60 * 30;
/** A session lasts this long after the last renewal: an active user stays signed in (see refreshSession). */
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
/** Renew a session cookie at most this often. */
const SESSION_RENEW_AFTER_MS = 12 * 60 * 60_000;
const USER_ACTIVE_EVERY_MS = 60 * 60_000;
const DELETED_COOKIE = "oc_deleted";
const DELETED_NOTICE_SECONDS = 60 * 30;
const OAUTH_MAX_AGE_SECONDS = 60 * 10;

/** Memberships that count: not in a workspace whose owner deleted the account (or that was purged). */
export const LIVE_MEMBERSHIP = { workspace: { deletionRequestedAt: null, deletedAt: null } } as const;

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
  /** Issued-at (ms): when this cookie was written (login or last renewal). Older cookies don't have it. */
  iat?: number;
  /** When the person logged in (ms); kept across renewals so a password reset still ends the session. */
  login?: number;
  /** UserSession row (Account → Devices). Cookies from before that table have none. */
  sid?: string;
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

function writeSessionCookie(
  store: Awaited<ReturnType<typeof cookies>>,
  userId: string,
  loginAt: number,
  sid: string,
): void {
  const now = Date.now();
  const payload: SessionPayload = { uid: userId, sid, iat: now, login: loginAt, exp: now + SESSION_MAX_AGE_SECONDS * 1000 };
  store.set(SESSION_COOKIE, encodeSigned(payload), { ...cookieBase, maxAge: SESSION_MAX_AGE_SECONDS });
}

/** Client IP behind Azure / Vercel (first X-Forwarded-For hop, IPv4 port removed). */
function clientIp(h: Headers): string | null {
  const first = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "";
  const ip = /^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(first) ? first.replace(/:\d+$/, "") : first;
  return ip.slice(0, 64) || null;
}

/** Starts a UserSession row for this browser. */
async function newSessionRow(userId: string): Promise<string> {
  const h = await headers();
  const row = await prisma.userSession.create({
    data: { userId, userAgent: h.get("user-agent")?.slice(0, 400) || null, ip: clientIp(h) },
    select: { id: true },
  });
  return row.id;
}

export async function createSession(userId: string): Promise<void> {
  const store = await cookies();
  writeSessionCookie(store, userId, Date.now(), await newSessionRow(userId));
  const before = await prisma.user.findUnique({ where: { id: userId }, select: { uiLanguage: true } });
  // The language picked last wins: one chosen on this browser (landing page, any switch) is kept and saved
  // to the account. A browser that never picked one gets the account's language, else Bangla (the default).
  const cookieLang = store.get(LANG_COOKIE)?.value;
  const uiLanguage = isLang(cookieLang) ? cookieLang : isLang(before?.uiLanguage) ? before.uiLanguage : DEFAULT_LANG;
  await prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date(), uiLanguage } });
  store.set(LANG_COOKIE, uiLanguage, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const sid = decodeSigned<SessionPayload>(store.get(SESSION_COOKIE)?.value)?.sid;
  if (sid) {
    await prisma.userSession
      .updateMany({ where: { id: sid, revokedAt: null }, data: { revokedAt: new Date() } })
      .catch(() => undefined);
  }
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
    where: { userId, ...LIVE_MEMBERSHIP },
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
    where: { userId: user.id, ...LIVE_MEMBERSHIP },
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
    include: {
      memberships: { where: LIVE_MEMBERSHIP, select: { workspace: { select: { id: true, status: true } } }, orderBy: { createdAt: "asc" } },
      sessions: { where: { id: session.sid ?? "-" }, select: { revokedAt: true, lastSeenAt: true } },
    },
  });
  if (!row) return none;
  const { memberships, sessions, ...user } = row;
  // A password reset logs out every session that was logged in before it (renewals keep the login time).
  const issuedAt = session.login ?? session.iat ?? session.exp - 14 * 24 * 60 * 60_000;
  if (user.passwordChangedAt && issuedAt < user.passwordChangedAt.getTime()) return none;
  // Logged out from Account → Devices: a revoked (or deleted) row ends this browser's login at once.
  const device = sessions[0];
  if (session.sid && (!device || device.revokedAt)) return none;
  // Older cookies without a row end with "log out other devices".
  if (!session.sid && user.sessionsRevokedAt && issuedAt < user.sessionsRevokedAt.getTime()) return none;
  if (session.sid && device && Date.now() - device.lastSeenAt.getTime() > USER_ACTIVE_EVERY_MS) {
    void prisma.userSession.update({ where: { id: session.sid }, data: { lastSeenAt: new Date() } }).catch(() => undefined);
  }
  // Email/password sign-ups can't use the app until they click the confirmation link (Google accounts are verified).
  if (!user.emailVerified) return none;
  // Deleted (or being deleted): every session ends; logging in again leads to the restore screen.
  if (user.status !== "ACTIVE") return none;
  // "Last active" for the super admin's inactivity list: at most one write an hour, never blocking.
  if (!user.lastActiveAt || Date.now() - user.lastActiveAt.getTime() > USER_ACTIVE_EVERY_MS) {
    void prisma.user.update({ where: { id: user.id }, data: { lastActiveAt: new Date() } }).catch(() => undefined);
  }
  const suspendedWorkspaceId = blockingWorkspaceId(user.platformRole, memberships);
  return suspendedWorkspaceId ? { user: null, suspendedWorkspaceId } : { user, suspendedWorkspaceId: null };
});

/**
 * Sliding session: called from a route handler (cookies can't change while rendering) by every open
 * dashboard. A valid session older than SESSION_RENEW_AFTER_MS gets a fresh 30-day cookie, so people who
 * use the app are never logged out; one unused for 30 days expires. Returns false when not signed in.
 */
export async function refreshSession(): Promise<boolean> {
  const { user } = await getSessionState();
  if (!user) return false;
  const store = await cookies();
  const session = decodeSigned<SessionPayload>(store.get(SESSION_COOKIE)?.value);
  if (!session) return false;
  const writtenAt = session.iat ?? session.exp - 14 * 24 * 60 * 60_000;
  // An older cookie without a session row gets one now, so it shows up under Account → Devices.
  if (session.sid && Date.now() - writtenAt < SESSION_RENEW_AFTER_MS) return true;
  writeSessionCookie(store, user.id, session.login ?? writtenAt, session.sid ?? (await newSessionRow(user.id)));
  const workspaceId = store.get(WORKSPACE_COOKIE)?.value;
  if (workspaceId) store.set(WORKSPACE_COOKIE, workspaceId, { ...cookieBase, maxAge: SESSION_MAX_AGE_SECONDS });
  return true;
}

/** The session row id of this browser, if its cookie has one. */
export async function currentSessionId(): Promise<string | null> {
  const store = await cookies();
  return decodeSigned<SessionPayload>(store.get(SESSION_COOKIE)?.value)?.sid ?? null;
}

/**
 * Ends every login of this user except this browser's. Server actions only (it may rewrite this
 * browser's cookie): an older cookie without a row first gets one, so it survives sessionsRevokedAt.
 */
export async function revokeOtherSessions(userId: string): Promise<number> {
  const store = await cookies();
  const session = decodeSigned<SessionPayload>(store.get(SESSION_COOKIE)?.value);
  if (!session || session.uid !== userId) return 0;
  let sid = session.sid;
  if (!sid) {
    sid = await newSessionRow(userId);
    writeSessionCookie(store, userId, Date.now(), sid);
  }
  const now = new Date();
  const [revoked] = await prisma.$transaction([
    prisma.userSession.updateMany({ where: { userId, revokedAt: null, id: { not: sid } }, data: { revokedAt: now } }),
    prisma.user.update({ where: { id: userId }, data: { sessionsRevokedAt: now } }),
  ]);
  return revoked.count;
}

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

/** Where to send a user right after signing in. No workspace → the "start a business / wait for an invite" screen. */
export async function homePathFor(user: Pick<User, "id" | "platformRole">): Promise<string> {
  const memberships = await prisma.membership.count({ where: { userId: user.id, ...LIVE_MEMBERSHIP } });
  if (memberships > 0) return "/dashboard";
  return isSuperAdmin(user) ? "/admin" : "/welcome";
}

export interface WorkspaceContext {
  user: User;
  workspace: Workspace;
  role: MembershipRole;
  membership: {
    id: string;
    role: MembershipRole;
    permissions: string[];
    mutedNotifications: string[];
    quietHoursStart: number | null;
    quietHoursEnd: number | null;
  };
  /** Role + module keys, for hasModule() / canAccessPath(). */
  access: MemberAccess;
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
    where: { userId: user.id, ...LIVE_MEMBERSHIP },
    include: { workspace: true },
    orderBy: { createdAt: "asc" },
  });
  if (memberships.length === 0) redirect(isSuperAdmin(user) ? "/admin" : "/welcome");

  const active = memberships.find((m) => m.workspaceId === preferredId) ?? memberships[0];
  // "Last active" on the team page: at most one write every few minutes, never blocking the page.
  if (!active.lastActiveAt || Date.now() - active.lastActiveAt.getTime() > LAST_ACTIVE_EVERY_MS) {
    void prisma.membership
      .update({ where: { id: active.id }, data: { lastActiveAt: new Date() } })
      .catch(() => undefined);
  }
  const membership = {
    id: active.id,
    role: active.role,
    permissions: active.permissions,
    mutedNotifications: active.mutedNotifications,
    quietHoursStart: active.quietHoursStart,
    quietHoursEnd: active.quietHoursEnd,
  };
  return {
    user,
    workspace: active.workspace,
    role: active.role,
    membership,
    access: { role: active.role, permissions: active.permissions },
  };
});

// ---------------------------------------------------------------------------
// Team permissions (see src/lib/permissions.ts)
// ---------------------------------------------------------------------------

const LAST_ACTIVE_EVERY_MS = 5 * 60_000;
const NO_ACCESS_BN = "অনুমতি নেই";
const NO_ACCESS_EN = "You don't have access to this.";

async function noAccessMessage(): Promise<string> {
  const store = await cookies();
  return store.get(LANG_COOKIE)?.value === "en" ? NO_ACCESS_EN : NO_ACCESS_BN;
}

/** Pages: the active workspace, or a redirect to the "no access" page when the member lacks `key`. */
export async function requireModule(key: ModuleKey, opts: { edit?: boolean } = {}): Promise<WorkspaceContext> {
  const ctx = await requireWorkspace();
  if (!hasModule(ctx.access, key)) redirect(`/dashboard/no-access?m=${key}`);
  // Pages that only exist to change things (new / edit / top-up) need full access.
  if (opts.edit && !canEditModule(ctx.access, key)) redirect(`/dashboard/no-access?m=${key}&v=1`);
  return ctx;
}

/** Pages: the active workspace, or a redirect to the "no access" page for anyone but the OWNER. */
export async function requireOwner(): Promise<WorkspaceContext> {
  const ctx = await requireWorkspace();
  if (!isOwnerRole(ctx.role)) redirect("/dashboard/no-access?m=owner");
  return ctx;
}

type ActionGuard = { ctx: WorkspaceContext; denied: null } | { ctx: null; denied: ActionResult<never> };

/**
 * Server actions: `const guard = await requireModuleAction("orders"); if (guard.denied) return guard.denied;`
 * Needs full access by default (actions change things); pass `{ view: true }` for read-only actions.
 */
export async function requireModuleAction(key: ModuleKey, opts: { view?: boolean } = {}): Promise<ActionGuard> {
  const ctx = await requireWorkspace();
  if (opts.view ? hasModule(ctx.access, key) : canEditModule(ctx.access, key)) return { ctx, denied: null };
  return { ctx: null, denied: fail(await noAccessMessage()) };
}

/** Server actions that only the OWNER may run (team, deleting the workspace, business type). */
export async function requireOwnerAction(): Promise<ActionGuard> {
  const ctx = await requireWorkspace();
  if (isOwnerRole(ctx.role)) return { ctx, denied: null };
  return { ctx: null, denied: fail(await noAccessMessage()) };
}

export interface ApiMemberContext {
  user: User;
  workspaceId: string;
  access: MemberAccess;
  mutedNotifications: string[];
  quietHoursStart: number | null;
  quietHoursEnd: number | null;
  /** When this member joined the business (older broadcast notifications are hidden). */
  joinedAt: Date;
}

/** API routes: the signed-in user's active membership, or null (no session / no workspace). */
export async function getApiMember(): Promise<ApiMemberContext | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const store = await cookies();
  const preferredId = store.get(WORKSPACE_COOKIE)?.value;
  const memberships = await prisma.membership.findMany({
    where: { userId: user.id, ...LIVE_MEMBERSHIP },
    select: {
      workspaceId: true,
      role: true,
      permissions: true,
      mutedNotifications: true,
      quietHoursStart: true,
      quietHoursEnd: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });
  if (memberships.length === 0) return null;
  const m = memberships.find((x) => x.workspaceId === preferredId) ?? memberships[0];
  return {
    user,
    workspaceId: m.workspaceId,
    access: { role: m.role, permissions: m.permissions },
    mutedNotifications: m.mutedNotifications,
    quietHoursStart: m.quietHoursStart,
    quietHoursEnd: m.quietHoursEnd,
    joinedAt: m.createdAt,
  };
}

type ApiGuard = { ctx: ApiMemberContext; denied: null } | { ctx: null; denied: NextResponse };

/**
 * API routes: 401 without a session or workspace, 403 without the module (null = any member).
 * View access is enough by default (GET); pass `{ edit: true }` for routes that change data.
 */
export async function requireModuleApi(key: ModuleKey | null, opts: { edit?: boolean } = {}): Promise<ApiGuard> {
  const ctx = await getApiMember();
  if (!ctx) return { ctx: null, denied: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (key && !(opts.edit ? canEditModule(ctx.access, key) : hasModule(ctx.access, key))) {
    return { ctx: null, denied: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { ctx, denied: null };
}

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

// ---------------------------------------------------------------------------
// Pending team invite: carried (signed) through login, sign-up and Google sign-in
// ---------------------------------------------------------------------------

const INVITE_COOKIE = "oc_invite";
const INVITE_COOKIE_SECONDS = 60 * 60 * 24;

export async function setPendingInvite(token: string): Promise<void> {
  const store = await cookies();
  store.set(INVITE_COOKIE, encodeSigned({ t: token, exp: Date.now() + INVITE_COOKIE_SECONDS * 1000 }), {
    ...cookieBase,
    maxAge: INVITE_COOKIE_SECONDS,
  });
}

export async function readPendingInvite(): Promise<string | null> {
  const store = await cookies();
  return decodeSigned<{ t: string; exp: number }>(store.get(INVITE_COOKIE)?.value)?.t ?? null;
}

export async function clearPendingInvite(): Promise<void> {
  const store = await cookies();
  store.delete(INVITE_COOKIE);
}

// ---------------------------------------------------------------------------
// Account being deleted: after a correct login (password or Google) we remember, briefly and signed,
// which account proved itself, so /account-deleted can offer to restore it. No session is created.
// ---------------------------------------------------------------------------

export async function setDeletedAccountNotice(userId: string): Promise<void> {
  const store = await cookies();
  store.set(DELETED_COOKIE, encodeSigned({ uid: userId, exp: Date.now() + DELETED_NOTICE_SECONDS * 1000 }), {
    ...cookieBase,
    maxAge: DELETED_NOTICE_SECONDS,
  });
}

export async function readDeletedAccountNotice(): Promise<string | null> {
  const store = await cookies();
  return decodeSigned<{ uid: string; exp: number }>(store.get(DELETED_COOKIE)?.value)?.uid ?? null;
}

export async function clearDeletedAccountNotice(): Promise<void> {
  const store = await cookies();
  store.delete(DELETED_COOKIE);
}

// ---------------------------------------------------------------------------
// Instagram account waiting for the merchant to agree that free credits will be removed (signed, 10 min)
// ---------------------------------------------------------------------------

const PENDING_IG_COOKIE = "oc_pending_ig";

export interface PendingInstagram {
  workspaceId: string;
  userId: string;
  account: { id: string; username: string | null; accessToken: string };
}

export async function setPendingInstagram(value: PendingInstagram): Promise<void> {
  const store = await cookies();
  store.set(PENDING_IG_COOKIE, encodeSigned({ ...value, exp: Date.now() + OAUTH_MAX_AGE_SECONDS * 1000 }), {
    ...cookieBase,
    maxAge: OAUTH_MAX_AGE_SECONDS,
  });
}

export async function readPendingInstagram(): Promise<PendingInstagram | null> {
  const store = await cookies();
  return decodeSigned<PendingInstagram & { exp: number }>(store.get(PENDING_IG_COOKIE)?.value);
}

export async function clearPendingInstagram(): Promise<void> {
  const store = await cookies();
  store.delete(PENDING_IG_COOKIE);
}
