import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { visibleWhere } from "@/lib/notification-store";
import {
  MODULES,
  accessLevel,
  allowedModules,
  canAccessPath,
  canEditModule,
  canReceiveNotification,
  firstAllowedPath,
  hasModule,
  moduleForPath,
  normalizePermissions,
  viewOnlyModules,
} from "../src/lib/permissions";

const owner = { role: "OWNER" as const, permissions: [] };
const inboxOnly = { role: "MODERATOR" as const, permissions: ["inbox"] };

test("OWNER has every module; a moderator only the listed ones", () => {
  for (const m of MODULES) assert.equal(hasModule(owner, m), true);
  assert.equal(hasModule(inboxOnly, "inbox"), true);
  assert.equal(hasModule(inboxOnly, "orders"), false);
  assert.deepEqual(allowedModules(inboxOnly), ["inbox"]);
  // Legacy roles count as moderators, never as owners.
  assert.equal(hasModule({ role: "ADMIN", permissions: [] }, "settings"), false);
});

test("normalizePermissions drops unknown keys and duplicates", () => {
  assert.deepEqual(normalizePermissions(["orders", "inbox", "x", "orders", 3]), ["inbox", "orders"]);
});

test("view-only: may open the module but not change it; full wins over view", () => {
  const viewer = { role: "MODERATOR" as const, permissions: ["orders:view", "inbox"] };
  assert.equal(accessLevel(viewer, "orders"), "view");
  assert.equal(hasModule(viewer, "orders"), true);
  assert.equal(canEditModule(viewer, "orders"), false);
  assert.equal(canEditModule(viewer, "inbox"), true);
  assert.equal(canAccessPath(viewer, "/dashboard/orders"), true);
  assert.deepEqual(viewOnlyModules(viewer), ["orders"]);
  assert.equal(canEditModule(owner, "billing"), true);
  assert.deepEqual(normalizePermissions(["orders:view", "orders", "inbox:view", "bad:view"]), ["inbox:view", "orders"]);
});

test("paths map to modules; team page is owner only; account is open", () => {
  assert.equal(moduleForPath("/dashboard/products/abc/edit"), "products");
  assert.equal(moduleForPath("/dashboard/topup"), "billing");
  assert.equal(moduleForPath("/dashboard/inboxes"), null);
  assert.equal(canAccessPath(inboxOnly, "/dashboard/inbox"), true);
  assert.equal(canAccessPath(inboxOnly, "/dashboard/orders"), false);
  // Home and announcements are permissions too now.
  assert.equal(moduleForPath("/dashboard"), "dashboard");
  assert.equal(canAccessPath(inboxOnly, "/dashboard"), false);
  assert.equal(canAccessPath({ role: "MODERATOR", permissions: ["dashboard"] }, "/dashboard"), true);
  assert.equal(canAccessPath(inboxOnly, "/dashboard/announcements"), false);
  assert.equal(firstAllowedPath(inboxOnly), "/dashboard/inbox");
  assert.equal(firstAllowedPath({ role: "MODERATOR", permissions: [] }), "/dashboard/account");
  assert.equal(canAccessPath(inboxOnly, "/dashboard/account"), true);
  assert.equal(canAccessPath(inboxOnly, "/dashboard/team"), false);
  assert.equal(canAccessPath(owner, "/dashboard/team"), true);
});

test("notifications follow modules", () => {
  assert.equal(canReceiveNotification(inboxOnly, "human"), true);
  assert.equal(canReceiveNotification(inboxOnly, "orders"), false);
  assert.equal(canReceiveNotification(inboxOnly, "credits"), false);
  assert.equal(canReceiveNotification(inboxOnly, "announcements"), false);
  assert.equal(canReceiveNotification({ role: "MODERATOR", permissions: ["announcements"] }, "announcements"), true);
  // On/off modules have no view level.
  assert.deepEqual(normalizePermissions(["dashboard:view"]), ["dashboard"]);
  assert.equal(canReceiveNotification({ role: "MODERATOR", permissions: ["bookings"] }, "orders"), true);
});

test("stored notifications follow modules, owner-only and per-user rows", () => {
  const where = visibleWhere({ kind: "member", userId: "u1", workspaceId: "w1", access: inboxOnly });
  const json = JSON.stringify(where);
  assert.ok(json.includes('"module":{"in":["inbox"]}'), "moderator sees only their modules");
  assert.ok(json.includes('"ownerOnly":false'), "moderator never sees owner-only rows");
  assert.ok(json.includes('"userId":"u1"'), "rows for one user stay theirs");
  const ownerJson = JSON.stringify(visibleWhere({ kind: "member", userId: "u2", workspaceId: "w1", access: owner }));
  assert.ok(!ownerJson.includes('"ownerOnly":false'), "owner sees owner-only rows");
  assert.deepEqual(visibleWhere({ kind: "admin", userId: "a" }), { audience: "ADMIN" });
});

// ---------------------------------------------------------------------------
// Guard test: every page, server action and API route that loads the active workspace must also
// check a module (requireModule*) or the owner (requireOwner*). Open-to-every-member files are listed.
// ---------------------------------------------------------------------------

const ROOT = join(__dirname, "..");

/** Files any member may use, with the reason. Paths are relative to the repo root, with "/". */
const ALLOWLIST: Record<string, string> = {
  "src/app/dashboard/layout.tsx": "shell for every member; filters the sidebar itself",
  "src/app/dashboard/page.tsx": "home; checks the dashboard module itself (redirects to the first allowed page)",
  "src/app/dashboard/account/page.tsx": "the member's own profile",
  "src/app/dashboard/notifications/page.tsx": "the member's own notifications; filtered to their modules by visibleWhere()",
  "src/app/dashboard/no-access/page.tsx": "the no-access page itself",
  "src/server/actions/account.ts": "the member's own profile and notification settings",
  "src/app/api/support/route.ts": "support chat for everyone",
};

/** Loads the workspace with no permission check: only allowed in ALLOWLIST files. */
const UNGUARDED_CALL = /\b(requireWorkspace|getActiveWorkspaceIdForUser)\(/;
/** Loads the member for an API route: the file must then check a module itself. */
const MEMBER_CALL = /\bgetApiMember\(/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

test("every workspace page, action and API route checks a module or the owner", () => {
  const files = [
    ...walk(join(ROOT, "src/app/dashboard")).filter((f) => /[\\/](page|layout)\.tsx$/.test(f)),
    ...walk(join(ROOT, "src/server/actions")),
    ...walk(join(ROOT, "src/app/api")).filter((f) => /[\\/]route\.ts$/.test(f)),
  ];
  const missing: string[] = [];
  for (const file of files) {
    const rel = relative(ROOT, file).replace(/\\/g, "/");
    if (rel.startsWith("src/app/api/v1/")) continue; // API keys, not sessions
    const src = readFileSync(file, "utf8");
    if (rel in ALLOWLIST) continue;
    if (UNGUARDED_CALL.test(src)) missing.push(rel);
    else if (MEMBER_CALL.test(src) && !/\b(hasModule|canEditModule|allowedModules)\(/.test(src)) missing.push(rel);
  }
  assert.deepEqual(missing, [], `Add requireModule*/requireOwner* (or an ALLOWLIST entry) to:\n${missing.join("\n")}`);
});
