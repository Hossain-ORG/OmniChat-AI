/**
 * Team permissions: which dashboard modules a workspace member may use.
 * Pure and safe to import from client code (sidebar, home) as well as server guards.
 *
 * OWNER always has every module. MODERATOR (and the legacy ADMIN / AGENT roles) has only the
 * modules listed in Membership.permissions.
 */
import type { MembershipRole } from "@prisma/client";

export const MODULES = [
  "dashboard",
  "inbox",
  "orders",
  "bookings",
  "products",
  "services",
  "comments",
  "creator",
  "channels",
  "settings",
  "billing",
  "developer",
  "announcements",
] as const;
export type ModuleKey = (typeof MODULES)[number];

/**
 * Free plan: moderators per business (accepted members + pending invites) when the super admin
 * has not set it (PlatformBillingSetting.freePlanMaxModerators). See freePlanModeratorLimit().
 */
export const FREE_PLAN_MAX_MODERATORS_DEFAULT = 3;
/** Most invites one workspace may create in 24 hours. */
export const MAX_INVITES_PER_DAY = 20;
/** Days an invite link stays valid. */
export const INVITE_TTL_DAYS = 7;

export const MODULE_LABELS: Record<ModuleKey, { bn: string; en: string }> = {
  dashboard: { bn: "ড্যাশবোর্ড", en: "Dashboard" },
  inbox: { bn: "ইনবক্স", en: "Inbox" },
  orders: { bn: "অর্ডার", en: "Orders" },
  bookings: { bn: "বুকিং", en: "Bookings" },
  products: { bn: "প্রোডাক্ট", en: "Products" },
  services: { bn: "সার্ভিস", en: "Services" },
  comments: { bn: "কমেন্ট", en: "Comments" },
  creator: { bn: "ক্রিয়েটর রিসোর্স", en: "Creator resources" },
  channels: { bn: "চ্যানেল", en: "Channels" },
  settings: { bn: "সেটিংস", en: "Settings" },
  billing: { bn: "ক্রেডিট ও টপ-আপ", en: "Credits & top-up" },
  developer: { bn: "ডেভেলপার API", en: "Developer API" },
  announcements: { bn: "অ্যানাউন্সমেন্ট", en: "Announcements" },
};

/** Modules that are simply on or off: there is nothing to change in them, so no "view only" level. */
export const TOGGLE_MODULES: readonly ModuleKey[] = ["dashboard", "announcements"];

export const PERMISSION_PRESETS: { key: string; bn: string; en: string; modules: ModuleKey[] }[] = [
  { key: "inbox", bn: "শুধু ইনবক্স", en: "Inbox only", modules: ["dashboard", "announcements", "inbox"] },
  {
    key: "orders",
    bn: "অর্ডার ম্যানেজার",
    en: "Order manager",
    modules: ["dashboard", "announcements", "inbox", "orders", "bookings", "comments"],
  },
  {
    key: "all-but-billing",
    bn: "বিলিং ছাড়া সব",
    en: "All except billing",
    modules: MODULES.filter((m) => m !== "billing" && m !== "developer"),
  },
];

export interface MemberAccess {
  role: MembershipRole;
  permissions: readonly string[];
}

export function isOwnerRole(role: MembershipRole): boolean {
  return role === "OWNER";
}

export function isModuleKey(value: unknown): value is ModuleKey {
  return typeof value === "string" && (MODULES as readonly string[]).includes(value);
}

/**
 * A stored permission: `"orders"` = full access (see and change), `"orders:view"` = see only.
 * OWNER rows store nothing and have full access to everything.
 */
export type PermissionValue = ModuleKey | `${ModuleKey}:view`;
export type AccessLevel = "none" | "view" | "full";

export const VIEW_SUFFIX = ":view";

export function viewKey(key: ModuleKey): `${ModuleKey}:view` {
  return `${key}${VIEW_SUFFIX}` as `${ModuleKey}:view`;
}

export function isPermissionValue(value: unknown): value is PermissionValue {
  if (isModuleKey(value)) return true;
  return typeof value === "string" && value.endsWith(VIEW_SUFFIX) && isModuleKey(value.slice(0, -VIEW_SUFFIX.length));
}

/** "অর্ডার" or "অর্ডার (শুধু দেখা)". */
export function permissionLabel(value: PermissionValue, lang: "bn" | "en"): string {
  const isView = value.endsWith(VIEW_SUFFIX);
  const key = (isView ? value.slice(0, -VIEW_SUFFIX.length) : value) as ModuleKey;
  const base = MODULE_LABELS[key][lang];
  return isView ? (lang === "bn" ? `${base} (শুধু দেখা)` : `${base} (view only)`) : base;
}

/** Every valid stored value, for input validation. */
export const PERMISSION_VALUES = [...MODULES, ...MODULES.map(viewKey)] as [PermissionValue, ...PermissionValue[]];

export function accessLevel(access: MemberAccess, key: ModuleKey): AccessLevel {
  if (isOwnerRole(access.role)) return "full";
  if (access.permissions.includes(key)) return "full";
  if (access.permissions.includes(viewKey(key))) return "view";
  return "none";
}

/** Keep only valid values, one per module (full wins over view), in MODULES order. */
export function normalizePermissions(values: readonly unknown[]): PermissionValue[] {
  const valid = values.filter(isPermissionValue);
  const out: PermissionValue[] = [];
  for (const m of MODULES) {
    if (valid.includes(m)) out.push(m);
    // On/off modules have no view level: a stray "dashboard:view" means on.
    else if (valid.includes(viewKey(m))) out.push(TOGGLE_MODULES.includes(m) ? m : viewKey(m));
  }
  return out;
}

/** May open this module's pages and read its data (full or view-only). */
export function hasModule(access: MemberAccess, key: ModuleKey): boolean {
  return accessLevel(access, key) !== "none";
}

/** May change things in this module (full access only). Every mutating server action checks this. */
export function canEditModule(access: MemberAccess, key: ModuleKey): boolean {
  return accessLevel(access, key) === "full";
}

/** Every module this member can open (any level). */
export function allowedModules(access: MemberAccess): ModuleKey[] {
  return MODULES.filter((m) => hasModule(access, m));
}

/** Modules this member can only look at. */
export function viewOnlyModules(access: MemberAccess): ModuleKey[] {
  return MODULES.filter((m) => accessLevel(access, m) === "view");
}

/**
 * Dashboard path prefix → module. `/dashboard` itself is the "dashboard" module (see moduleForPath).
 * Paths not listed (account, no-access) are open to every member, except OWNER_ONLY_PATHS.
 */
export const ROUTE_MODULE: { prefix: string; module: ModuleKey }[] = [
  { prefix: "/dashboard/inbox", module: "inbox" },
  { prefix: "/dashboard/orders", module: "orders" },
  { prefix: "/dashboard/bookings", module: "bookings" },
  { prefix: "/dashboard/products", module: "products" },
  { prefix: "/dashboard/services", module: "services" },
  { prefix: "/dashboard/comments", module: "comments" },
  { prefix: "/dashboard/creator-resources", module: "creator" },
  { prefix: "/dashboard/channels", module: "channels" },
  { prefix: "/dashboard/settings", module: "settings" },
  { prefix: "/dashboard/credits", module: "billing" },
  { prefix: "/dashboard/topup", module: "billing" },
  { prefix: "/dashboard/developer-api", module: "developer" },
  { prefix: "/dashboard/announcements", module: "announcements" },
];

export const OWNER_ONLY_PATHS = ["/dashboard/team", "/dashboard/activity"];

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function moduleForPath(pathname: string): ModuleKey | null {
  if (pathname === "/dashboard") return "dashboard";
  return ROUTE_MODULE.find((r) => matchesPrefix(pathname, r.prefix))?.module ?? null;
}

/** Whether this member may open a dashboard path (used by the sidebar; pages enforce it on the server). */
export function canAccessPath(access: MemberAccess, pathname: string): boolean {
  if (OWNER_ONLY_PATHS.some((p) => matchesPrefix(pathname, p))) return isOwnerRole(access.role);
  const mod = moduleForPath(pathname);
  return mod ? hasModule(access, mod) : true;
}

/** Notification types (src/lib/notification-prefs.ts) → the module a member needs to receive them. */
export const NOTIFICATION_MODULE: Record<string, ModuleKey | ModuleKey[] | null> = {
  human: "inbox",
  orders: ["orders", "bookings"],
  comments: "comments",
  credits: "billing",
  topup: "billing",
  support: null,
  announcements: "announcements",
  team: null,
};

/** Notification types only the OWNER gets. */
const OWNER_NOTIFICATIONS = new Set(["team"]);

export function canReceiveNotification(access: MemberAccess, type: string): boolean {
  if (OWNER_NOTIFICATIONS.has(type)) return isOwnerRole(access.role);
  const need = NOTIFICATION_MODULE[type];
  if (!need) return true;
  return Array.isArray(need) ? need.some((m) => hasModule(access, m)) : hasModule(access, need);
}

/** Where a member lands when they can't open the dashboard home: the first page they may use. */
const LANDING_PAGES: { module: ModuleKey; path: string }[] = [
  { module: "dashboard", path: "/dashboard" },
  { module: "inbox", path: "/dashboard/inbox" },
  { module: "orders", path: "/dashboard/orders" },
  { module: "bookings", path: "/dashboard/bookings" },
  { module: "comments", path: "/dashboard/comments" },
  { module: "products", path: "/dashboard/products" },
  { module: "services", path: "/dashboard/services" },
  { module: "creator", path: "/dashboard/creator-resources" },
  { module: "channels", path: "/dashboard/channels" },
  { module: "settings", path: "/dashboard/settings" },
  { module: "billing", path: "/dashboard/credits" },
  { module: "developer", path: "/dashboard/developer-api" },
  { module: "announcements", path: "/dashboard/announcements" },
];

export function firstAllowedPath(access: MemberAccess): string {
  return LANDING_PAGES.find((p) => hasModule(access, p.module))?.path ?? "/dashboard/account";
}
