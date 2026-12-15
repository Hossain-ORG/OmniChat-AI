# Next module: Team / Moderators

Status: **planned, not started.** Agreed to build this after launch (2026-12-15).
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

## Open questions (ask the user before building)

1. Is on/off per module enough, or is "view only" also needed (for example see orders but not change status)?
2. Can a moderator see the credit balance without `billing` access?
3. Should the moderator limit (5) be the same for every package, or depend on the package?
4. Should team inbox replies show which person replied (needs `actorUserId`)?
