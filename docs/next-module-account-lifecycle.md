# Module: Account lifecycle (one workspace per email, account deletion, inactivity)

Status: **built 2026-12-16; migration applied to Neon 2026-12-16; manual test pending.** Read this first, then check "current state" against the code.

## Decisions (user, 2026-12-16)

1. **One email = one workspace.** An account is either the owner of one business or a moderator in one team.
   - A business owner cannot accept an invite with the same email. A moderator cannot open a business with the same email.
   - Kept as a **limit**, not a rewrite: `User.maxWorkspaces` (null = `MAX_WORKSPACES_PER_USER` = 1). A super admin can raise it per user (agencies).
   - The switcher / multi-workspace code stays. Accounts that already have 2+ workspaces keep them; the rule applies to new joins only.
   - Ownership transfer is unaffected (the old owner stays in the same workspace as a moderator).
2. **Account deletion is soft, then real.**
   - Day 0: status `DELETION_PENDING`. The bot stops at once. Facebook / Instagram tokens are removed (restore = reconnect the page). Moderators are removed; pending invites revoked.
   - Days 0–7: logging in shows "your account is being deleted — restore it?". One click restores.
   - Days 7–30: the user can't restore it themself; support (super admin) can. Logging in (password or Google) offers "start fresh": the old data is purged now and the same email continues with no free credits. Sign-up with that email is refused with "log in instead".
   - Day 30: purge. Business data is deleted for real (customers, chats, orders, bookings, products, services, comments, channels, media rows, keys, rules). **Kept:** the user row anonymised, the workspace row (empty), the credit ledger + top-up requests (financial records), and the email's free-credit claim.
   - What the user is told is the truth: 7 days self-restore, 30 days via support, then permanent.
3. **Free credits once per email**, and **once per Facebook page**.
   - Email is normalised before the check: lower-case; `+tag` removed; for gmail.com / googlemail.com dots removed and domain = gmail.com.
   - `FreeCreditClaim` (emailKey unique) is written when a workspace gets the welcome bonus. A second business for the same emailKey gets 0.
   - `FreeCreditPageClaim` (page/IG id unique): when a page is connected to a workspace whose welcome bonus is still unspent, and that page already brought a bonus to another workspace, the unspent welcome free credits are withdrawn (ledger row, owner told).
4. **No workspace → choice screen** (`/welcome`), instead of a login error. Shown to a moderator who left / was removed, an account whose business was purged and restarted, etc.
   - "Start my business" (business name → onboarding; free credits only if the email never had them)
   - "Wait for an invite" (log out)
   - "Delete account"
5. **Inactivity for super admin.** `User.lastLoginAt` (exists) + `User.lastActiveAt` (new, written at most hourly). New `/admin/users` page: name, email, workspace + role, last login, last active, days inactive, status; sort + filter; actions: restore, purge now, workspace limit.

## Current state (checked 2026-12-16)

- `provisionWorkspace()` (src/lib/workspaces.ts) always grants `env.defaultFreeCredits`. Called from `registerAction` and `signInWithGoogleProfile` (new Google user without an invite).
- `acceptInvite()` (src/lib/team.ts) checks only "already a member of this workspace" and seat limits.
- No account or workspace deletion exists. `/api/meta/data-deletion` deletes conversations by Meta user id (customer side), unrelated.
- No cron / scheduler. One PM2 process.
- Login with no membership fails with "you're not on any team"; `requireWorkspace()` redirects to `/login?error=no_workspace`.
- Bot gating checks `workspace.status === "SUSPENDED"` in: chat-pipeline.ts, comment-pipeline.ts, api/widget/chat, api-keys.ts.
- `Channel @@unique([type, externalId])`: a page can be in one workspace only.

## Data model (migration `20261216100000_account_lifecycle`)

```prisma
enum UserStatus { ACTIVE DELETION_PENDING DELETED }

model User {
  status              UserStatus @default(ACTIVE)
  deletionRequestedAt DateTime?
  deletedAt           DateTime?      // purge time
  lastActiveAt        DateTime?
  maxWorkspaces       Int?           // null = MAX_WORKSPACES_PER_USER
}

model Workspace {
  deletionRequestedAt DateTime?      // owner deleted their account; bot off, hidden from members
  deletedAt           DateTime?      // purged
}

model FreeCreditClaim     { emailKey String @id; workspaceId String?; amount Int; createdAt }
model FreeCreditPageClaim { pageKey String @id; workspaceId String?; createdAt }   // "MESSENGER:<id>" / "INSTAGRAM:<id>"
```

Backfill: one `FreeCreditClaim` per owner email whose workspace has a BONUS ledger row; one `FreeCreditPageClaim` per connected Meta channel.

## Build order

1. ✅ This spec.
2. ✅ Schema + migration + backfill. `src/lib/email-key.ts` (normaliser + tests). `provisionWorkspace` honours the claim. One-workspace limit in `acceptInvite` (new `InviteError` code `limit`), shown on the invite page / Google callback.
3. ✅ `/welcome` screen for users with no workspace + `createOwnBusinessAction`. Login / Google / `requireWorkspace` send such users there.
4. ✅ Account deletion: Account page "Delete account" (ConfirmDialog, type email; owner with a team gets a warning + transfer link), `requestAccountDeletionAction`, `restoreAccountAction`, login + Google handling, `/account-deleted` page (after day 7: "start fresh" after a correct login, not on sign-up, so nobody can wipe an account just by registering its email), bot gating via `isWorkspaceLive()`, page takeover from a pending workspace.
5. ✅ `/admin/users` (inactivity, status, restore, purge now, limit) + `purgeExpiredAccounts()` run by `/api/cron/purge-accounts` (CRON_SECRET) and a crontab line in deploy/README.md; also runs lazily when the admin opens the page.
6. ✅ Page-based free-credit lock on channel connect.
7. ✅ `npx tsc --noEmit`, `npm test`, guard test still green; privacy page text.

## Implementation notes (2026-12-16)

Where things are:
- Rules + pure helpers: `src/lib/account-lifecycle.ts` (limits, day counts, `deletionPhase`, `isWorkspaceLive`, limit message). Email key: `src/lib/email-key.ts`. Tests: `tests/account-lifecycle.test.ts`.
- One workspace per email: `canAddWorkspace()` / `liveWorkspaceCount()` in `src/lib/team.ts`; `acceptInvite` throws `InviteError("limit")`; the invite page says so before Join.
- `LIVE_MEMBERSHIP` (src/lib/auth.ts): every membership lookup for a user ignores workspaces that are being deleted or purged.
- No workspace → `homePathFor()` returns `/welcome` (never null now); `requireWorkspace()` redirects there. `/welcome` = `components/lifecycle/welcome-panel.tsx` + `createOwnBusinessAction` / `joinMyPendingInviteAction` (src/server/actions/lifecycle.ts).
- Deletion: `src/lib/account-deletion.ts` (`requestAccountDeletion`, `restoreAccount`, `purgeUser`, `purgeExpiredAccounts`). Account page → `DeleteAccountButton` (types email). Login / Google on a pending account set a signed `oc_deleted` cookie and go to `/account-deleted` (restore within 7 days; afterwards "start fresh" = purge now + new user row with the same email and login method, no free credits). `getSessionState` ends sessions of non-ACTIVE users and writes `User.lastActiveAt` hourly.
- Bot gating uses `isWorkspaceLive()` in chat-pipeline, comment-pipeline, widget chat and API keys.
- Admin: `/admin/users` (filters inactive 7/30/90, role, status; sort longest-inactive) with restore / purge now / workspace limit (`src/server/actions/admin.ts`). Opening the page also purges due accounts. Daily job: `POST /api/cron/purge-accounts` with `CRON_SECRET` (crontab line in deploy/README.md). Admin workspaces list badges deleted / pending businesses.
- Page bonus: `src/lib/free-credits.ts` (`claimPageBonus`, `releasePageFromDeletedWorkspace`), called from channel connect (manual, page picker, Instagram callback).
- Privacy policy section 4 describes the deletion timeline.

Differences from the plan / things to know:
- Restoring brings back the business and its data but **not** the moderators (they were removed at deletion), revoked invites or revoked API keys. Pages must be reconnected (tokens were removed).
- If someone connects a page that is still linked to a business being deleted, that old channel (and its chats) is deleted so the page can move.
- The withdrawn page bonus is written as an `ADMIN_DEDUCT` ledger row with no actor and a fixed note.
- Cloudinary files of a purged business are not deleted automatically; they show as unused in `/admin/media`.

### Follow-up (2026-12-16, user asked)
- **Warn before free credits are cut.** `pageBonusRisk()` (src/lib/free-credits.ts) computes the loss without writing. The page picker marks such pages and asks in a ConfirmDialog; `connectSelectedMetaPagesAction` / `connectMetaChannelAction` refuse unless `acceptCreditLoss: true`. Instagram OAuth: the callback parks the account in a signed `oc_pending_ig` cookie (10 min) and the Channels page shows `InstagramCreditConfirm` → `confirmInstagramConnectAction`. Shared connect logic: `src/lib/instagram-connect.ts`.
- **One page = one account, said out loud.** The picker shows pages connected to another account as disabled ("remove it there first"), an Instagram in another account as a note, and the action reports skipped pages instead of silently ignoring them.
- **Support can free a stuck page:** disconnect button per channel on `/admin/workspaces/[id]` (`adminDisconnectChannelAction`), and the admin workspace search finds a business by page / Instagram ID.
- **Delete dialog** warns about paid credits and pending top-ups. **Top-up approval** is refused for a purged business.
- Known, not handled: an invite sent to an email that already has a business holds a seat until it expires or is revoked (the owner isn't told, to avoid revealing who has an account).
- Review fixes (2026-12-16): an invite that a logged-in account can't accept (already in a business) is cleared from the `oc_invite` cookie at login / Google, so later logins go home instead of back to the invite; the credit-loss warning only counts pages that would really connect (not ones still held by another live business); chats assigned to a moderator are unassigned when they are removed, leave, or delete their account.
