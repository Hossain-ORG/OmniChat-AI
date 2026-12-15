# Next module: Team / Moderators

Status: **in progress (started 2026-12-15).** Agreed to build this after launch (2026-12-15).
When work starts, read this file first, then check the "current state" facts below against the code before you rely on them.

## Goal

- A merchant (workspace OWNER) can add one or more moderators.
- For each moderator the owner picks which modules they can access.
- The same person can be a moderator in several merchants, with different access in each.
- Access is enforced on the server (pages, API routes, server actions), not just by hiding menu items.

## Current state (checked 2026-12-15)

- `Membership` (prisma/schema.prisma) is already many-to-many: `userId`, `workspaceId`, `role MembershipRole @default(OWNER)`, `@@unique([userId, workspaceId])`.
- `enum MembershipRole { OWNER ADMIN AGENT }` exists, but **role is never checked anywhere**. Any member can do everything.
- The active workspace comes from a cookie (`WORKSPACE_COOKIE` in src/lib/auth.ts):
  - `requireWorkspace()` and `getActiveWorkspaceIdForUser()` choose the membership that matches the cookie, else the oldest one.
  - **There is no workspace switcher UI**, and nothing in the app sets that cookie apart from auth.ts.
- `requireWorkspace()` returns `{ user, workspace, role }`. It re-reads the DB on every request, so removing a member takes effect at once.
- Push subscriptions (`PushSubscription`) are per workspace and user.
- `Workspace.mutedNotifications` (notification sound/push settings) is **per workspace**, not per member.
- Messages store a team reply as `role: "AGENT"` with no user id, so we can't tell which person replied.
- Email is sent through Resend, which has no verified domain yet. It can only send to the account's own address, so invite emails to other people will not arrive until the domain is set up.
- Registering always provisions a new workspace with `DEFAULT_FREE_CREDITS` (src/lib/workspaces.ts).

### Files that call `requireWorkspace()` (every one needs a module check)

Pages:
- src/app/dashboard/layout.tsx
- src/app/dashboard/page.tsx (home)
- account, announcements, bookings, channels, comments, creator-resources, credits, developer-api, inbox, orders, products (+ new, [id]/edit), services (+ new, [id]/edit), settings, topup

Server actions:
- src/server/actions/ai-training.ts
- announcements.ts
- api-keys.ts
- billing.ts
- bookings.ts
- channels.ts
- comments.ts
- creator-resources.ts
- inbox.ts
- orders.ts
- products.ts
- services.ts
- settings.ts

API routes that use `getCurrentUser` / `getActiveWorkspaceIdForUser`:
- inbox/messages
- instagram/connect, instagram/callback
- meta/connect, meta/callback, meta/posts
- notifications/human, notifications/push-subscribe
- preview-doc
- pusher/auth
- upload
- support (uses `requireWorkspace`)

`/api/v1` uses API keys, not sessions, so it is not affected.

## Modules (permission keys)

| key | covers |
|---|---|
| `inbox` | /dashboard/inbox, conversations, api/inbox/*, ai-training (teach AI from a reply) |
| `orders` | /dashboard/orders, actions/orders |
| `bookings` | /dashboard/bookings, actions/bookings |
| `products` | /dashboard/products/*, actions/products, upload kind=product |
| `services` | /dashboard/services/*, actions/services |
| `comments` | /dashboard/comments, actions/comments, api/meta/posts |
| `creator` | /dashboard/creator-resources, actions/creator-resources |
| `channels` | /dashboard/channels, actions/channels, meta/instagram connect + callback |
| `settings` | /dashboard/settings, actions/settings |
| `billing` | /dashboard/credits, /dashboard/topup, actions/billing |
| `developer` | /dashboard/developer-api, actions/api-keys |

- Everyone in the workspace: dashboard home (only shows stats for allowed modules), account (their own profile), announcements, support chat.
- **OWNER only:** the team page, deleting the workspace, changing the business type.
- First version: each module is on or off. "View only vs edit" may come later (see open questions).

## Data model

```prisma
model Membership {
  // existing fields …
  role        MembershipRole @default(OWNER)   // use OWNER and MODERATOR; map ADMIN/AGENT → MODERATOR
  permissions String[]       @default([])      // module keys; ignored for OWNER (always all)
  invitedById String?
  mutedNotifications String[] @default([])     // move notification settings to the member level
}

model MemberInvite {
  id          String   @id @default(cuid())
  workspaceId String
  email       String
  permissions String[]
  tokenHash   String   @unique   // sha256 of a random token; never store the token itself
  invitedById String
  expiresAt   DateTime           // 7 days
  acceptedAt  DateTime?
  revokedAt   DateTime?
  createdAt   DateTime @default(now())
  @@index([workspaceId])
}
```

Optional, for accountability: add `actorUserId` to `Message` (team replies) and to `Order` / `Booking` status changes.

Migration: write SQL in prisma/migrations/<timestamp>_team_members/ (migrations are hand-written; apply with `prisma migrate deploy`). Keep existing members working: existing OWNER rows need no change.

## Enforcement

1. `src/lib/permissions.ts`, which is pure and safe on the client:
   - `MODULES`
   - `hasModule(ctx, key)`: OWNER is always true
   - a `ROUTE_MODULE` map from path prefix to module, used by the sidebar and the guards.
2. `requireModule(key)` in src/lib/auth.ts:
   - wraps `requireWorkspace()`
   - pages: redirect to a "no access" page
   - server actions: `fail("অনুমতি নেই")`
   - API routes: 403
3. Add the check to every file listed above. Each action must use the module of what it changes. For example, the upload route checks the module from `kind`.
4. Add a **guard test** under tests/ that fails if a page, action or API file uses `requireWorkspace(` but not `requireModule(`/`requireOwner(`. The exceptions (home, account, announcements, support) go in an explicit allowlist.
5. `pusher/auth`: authorise `private-workspace-<id>` only for members of that workspace.
6. Notifications are filtered per member:
   - send push/realtime events only to members who have the module (orders → `orders`, comments → `comments`, credits/topup → `billing`)
   - and who have not muted that type.
   - Move `mutedNotifications` from Workspace to Membership, and copy the current workspace value to the owner.
7. Workspace switching across tabs:
   - Server actions should take the `workspaceId` the page was rendered with and check it matches the active one.
   - If it doesn't, return an error saying "you switched business in another tab, reload".

## Invite flow

1. The owner fills in the Team dialog: email + modules (with presets).
   - Create a `MemberInvite` and show a link `/invite/<token>`.
   - Send the email when Resend has a verified domain. Until then, show a **Copy link** button (WhatsApp etc.) as the main way to share it.
2. `/invite/<token>`:
   - Logged in with the same email → "RFC Gadget invited you as a moderator" → Accept. This creates the `Membership` and sets the workspace cookie.
   - Not logged in → login, or register with the email filled in.
   - **Registering from an invite must not create a new workspace and must not grant free credits**, to stop free-credit farming.
   - The account email must match the invite email (case-insensitive).
   - If the token is expired, revoked or already used, show a clear message.
3. The owner can:
   - edit a moderator's modules
   - remove a moderator (takes effect immediately)
   - re-send or revoke a pending invite.
4. Limits and protections:
   - At most 5 moderators per workspace; put this in one constant.
   - Rate-limit invites (for example 20/day per workspace).
   - Nobody can remove or demote the last OWNER.
   - Moderators cannot see the team page.

## UI

**Settings → টিম tab (or /dashboard/team), shown to the OWNER only:**
```
টিম মেম্বার (২/৫)                    [+ মডারেটর যোগ করুন]
┌──────────────────────────────────────────────────┐
│ 👤 রাকিব হাসান   rakib@...    মডারেটর            │
│    [ইনবক্স] [অর্ডার] [কমেন্ট]      [এডিট] [সরান] │
├──────────────────────────────────────────────────┤
│ ✉ nadia@...   ইনভাইট পেন্ডিং (৬ দিন বাকি)        │
│                     [লিংক কপি] [বাতিল]           │
└──────────────────────────────────────────────────┘
```

**Add/edit dialog:**
```
ইমেইল: [____________]
দ্রুত বাছাই: (•) শুধু ইনবক্স  ( ) অর্ডার ম্যানেজার  ( ) বিলিং ছাড়া সব
☑ ইনবক্স   ☑ অর্ডার   ☐ প্রোডাক্ট   ☑ কমেন্ট
☐ সেটিংস   ☐ চ্যানেল   ☐ ক্রেডিট ও টপ-আপ
                                   [ইনভাইট পাঠান]
```

**Header workspace switcher** (only when the user is in 2 or more workspaces):
```
[🏪 RFC Gadget · মডারেটর ▾]  →  Naim Hub · মডারেটর
                                Hossain Store · Owner
```
- It sets the workspace cookie through a server action and calls `router.refresh()`.
- It also refreshes Pusher subscriptions and the notification counts.

**What a moderator sees:**
- The sidebar shows only allowed modules.
- Opening a blocked URL shows a friendly "এই পেজের অনুমতি নেই" page.
- Home shows only stats for allowed modules.
- Credit pill:
  - hidden if they don't have `billing`, or
  - shown as balance only with no top-up link. Decide which (see open questions).
- In inbox replies (if `actorUserId` is added), show the name of the person who replied.

**Mobile:** must work at 360px (Samsung J2), like the rest of the app. Use the shared components: Card, Table, Pagination, Switch, Badge, `toast` from "@/lib/toast", `localizeMessage`. All text must be in Bangla and English.

## Build order

1. Schema + migration, `permissions.ts`, `requireModule` / `requireOwner`.
2. Add the guards to all pages, actions and API routes, plus the guard test.
3. Team page, invite model, invite accept page, register-from-invite (no workspace, no free credits).
4. Workspace switcher, Pusher auth check, per-member notification filtering and settings.
5. Sidebar/home filtering, no-access page, mobile check at 360px.
6. Optional: `actorUserId` on team replies and order changes.
7. Run `npx tsc --noEmit`, `npm test`, and a manual test with two accounts and two workspaces:
   - a moderator can't open a blocked page or call a blocked action
   - removing a moderator takes effect at once
   - a switch in one tab is caught in the other tab.

## Decisions (answered 2026-12-15)

1. On/off per module is enough. No "view only" for now.
2. Without `billing`, a moderator sees the credit balance but no top-up link.
3. The moderator limit is 5 for every package (one constant).
4. Yes: team inbox replies show who replied (`actorUserId` on Message; also on Order/Booking status changes).

## Implementation notes (2026-12-15)

Built: steps 1–6 of the build order. Still to do: apply the migration, a manual two-account test, and a 360px check in the browser.

Where things are:
- Schema + migration: `prisma/migrations/20261215190000_team_members/` (adds `MODERATOR`, `Membership.permissions/invitedById/mutedNotifications`, `MemberInvite`, `actorUserId` on Message/Order/Booking; copies workspace mutes to owners).
- `src/lib/permissions.ts` (modules, presets, `MAX_MODERATORS`, route map, notification → module).
- Guards in `src/lib/auth.ts`: `requireModule` / `requireOwner` (pages), `requireModuleAction` / `requireOwnerAction` (actions), `requireModuleApi` / `getApiMember` (API routes); pending-invite cookie helpers.
- Invites: `src/lib/team.ts`, `src/server/actions/team.ts`, `/invite/[token]` (+ `/continue` route that stores the invite in a signed cookie before login / sign-up / Google).
- UI: `/dashboard/team`, `/dashboard/no-access`, `components/team/*`, `components/app-shell/workspace-switcher.tsx`, `workspace-tab-guard.tsx`; per-member notification settings on the Account page.
- Guard test: `tests/team-permissions.test.ts`.

Differences from the plan above:
- **Cross-tab switching** is handled in the browser, not by passing `workspaceId` to every action: tabs announce their business (BroadcastChannel + storage event), and a tab showing an old business is covered by a "reload" overlay.
- **Realtime (Pusher) events** still go to one workspace channel; the browser ignores events for modules the member lacks. Web Push is filtered on the server per member (module + mute).
- **Invite links can't be shown again** (only the hash is stored). "New link" rotates the token and extends the expiry; the old link stops working.
- Legacy `ADMIN` / `AGENT` enum values are kept (Postgres can't drop enum values easily) and are treated as `MODERATOR`.
- **Joining needs a proven email** (user decision, 2026-12-15): an email/password sign-up from an invite creates an unconfirmed account with no workspace and does NOT accept the invite; `confirmEmailAction` (or a later login with a confirmed email) accepts the newest valid invite for that email via `src/lib/team-join.ts`. Google sign-in with the invited email joins straight away. Until Resend has a verified domain, invitees should use **Google**.
- A moderator can leave a team from the Account page.
- Orders/bookings show "last changed by"; inbox replies show the sender's name.

### Follow-up round (2026-12-15, migration `20261215200000_team_extras`, applied)
- **Conversation assignment:** `Conversation.assignedToId`; `assignConversationAction`; an agent reply auto-assigns an unassigned chat; inbox filter chips (mine / unassigned) and an assignee picker, shown only when more than one member can use the inbox. The assignee gets a push.
- **Typing indicator:** `agentTypingAction` (throttled to one call per 3 s) → Pusher `agent-typing` → `<TypingIndicator>` in the reply box.
- **Activity log:** `ActivityLog` model, `logActivity()` (never throws), labels in `src/lib/activity-labels.ts`, owner-only page `/dashboard/activity`.
- **Member stats** (30 days) and **last active** (`Membership.lastActiveAt`, written at most every 5 min) on the team page.
- **Owner is notified** when someone joins (`team` notification type, owner-only).
- **View-only access:** a permission value is `module` (full) or `module:view`. `hasModule` = may open pages / read; `canEditModule` = may change. `requireModuleAction` needs full access unless called with `{ view: true }`; `requireModuleApi` needs view unless called with `{ edit: true }`; upload and channel-connect routes check `canEditModule`. Pages hide add/edit/delete/status controls for viewers (`readOnly` props; settings uses a disabled `<fieldset>`; inbox hides the reply box), new/edit/top-up pages use `requireModule(key, { edit: true })`, and AppShell shows a "view-only" banner. Chat assignees must have full inbox access.
- **Moderator limit per workspace:** `Workspace.maxModerators` (null = `MAX_MODERATORS`), read through `moderatorLimit()` in `src/lib/team.ts`; super admins set it on `/admin/workspaces/[id]`.
- **Ownership transfer:** `transferOwnershipAction` (owner types the business name). The moderator becomes OWNER; the old owner becomes a MODERATOR with full access to every module. Logged as `team.transfer`.
- **Dashboard and announcements are permissions** (2026-12-15): modules `dashboard` (the `/dashboard` home) and `announcements`, on/off only (`TOGGLE_MODULES`, no view level). Without `dashboard` a member lands on `firstAllowedPath()`. Nobody gets them automatically: the owner turns them on per moderator (the presets include them).
- **Google sign-in without the invite cookie** still joins: the callback looks up a pending invite for the Google email (and doesn't create a business for a new account in that case).
