/** Account lifecycle rules (docs/next-module-account-lifecycle.md). Pure: safe on the client. */

/** Workspaces (own business + teams) one account may be in, unless a platform admin raises User.maxWorkspaces. */
export const MAX_WORKSPACES_PER_USER = 1;
/** Days after asking to delete during which the user can restore the account by logging in. */
export const ACCOUNT_SELF_RESTORE_DAYS = 7;
/** Days after asking to delete when the account's business data is removed for good. */
export const ACCOUNT_PURGE_DAYS = 30;

const DAY_MS = 86_400_000;

export type DeletionPhase = "self_restore" | "support_restore" | "expired";

/** Where a pending deletion stands: the user may restore, only support may, or it is due to be purged. */
export function deletionPhase(requestedAt: Date, now = new Date()): DeletionPhase {
  const age = now.getTime() - requestedAt.getTime();
  if (age < ACCOUNT_SELF_RESTORE_DAYS * DAY_MS) return "self_restore";
  if (age < ACCOUNT_PURGE_DAYS * DAY_MS) return "support_restore";
  return "expired";
}

export function selfRestoreUntil(requestedAt: Date): Date {
  return new Date(requestedAt.getTime() + ACCOUNT_SELF_RESTORE_DAYS * DAY_MS);
}

export function purgeAt(requestedAt: Date): Date {
  return new Date(requestedAt.getTime() + ACCOUNT_PURGE_DAYS * DAY_MS);
}

export function workspaceLimitFor(user: { maxWorkspaces: number | null }): number {
  return user.maxWorkspaces ?? MAX_WORKSPACES_PER_USER;
}

/** Whether the bot / widget / API may serve this workspace. */
export function isWorkspaceLive(ws: { status: string; deletionRequestedAt: Date | null; deletedAt?: Date | null }): boolean {
  return ws.status === "ACTIVE" && !ws.deletionRequestedAt && !ws.deletedAt;
}

/** Whole days since `date` (0 for today, null when never). */
export function daysSince(date: Date | null, now = new Date()): number | null {
  if (!date) return null;
  return Math.max(0, Math.floor((now.getTime() - date.getTime()) / DAY_MS));
}

/** Shown when an account that is already in a workspace tries to join or open another one. */
export const WORKSPACE_LIMIT_BN =
  "এই ইমেইল আগেই একটি ব্যবসায় যুক্ত আছে। একটি ইমেইল দিয়ে একটিই ব্যবসা চালানো বা একটি টিমে থাকা যায়। যোগ দিতে অন্য একটি ইমেইল ব্যবহার করুন।";
export const WORKSPACE_LIMIT_EN =
  "This email is already linked to a business. One email can run one business or be on one team. Use another email to join.";
