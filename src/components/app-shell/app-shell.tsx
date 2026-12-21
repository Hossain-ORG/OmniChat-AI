"use client";

import Link from "next/link";
import { SessionKeepAlive } from "@/components/app-shell/session-keep-alive";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { ThemeSwitcher } from "@/components/shared/theme-switcher";
import {
  Bell,
  Briefcase,
  Building2,
  UserSearch,
  Eye,
  CalendarCheck2,
  ChevronDown,
  Code2,
  Coins,
  CreditCard,
  History,
  Headset,
  Inbox,
  Languages,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageCircle,
  MessageSquareText,
  Package,
  Phone,
  Plug,
  ReceiptText,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  UserRound,
  Wallet,
  type LucideIcon,
  Images,
  UsersRound,
  KeyRound,
  Calculator,
} from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { WhatsappIcon } from "@/components/shared/brand-icons";
import { HumanAlertWatcher } from "@/components/app-shell/human-alert-watcher";
import { AdminAlertWatcher } from "@/components/admin/admin-alert-watcher";
import { SupportChatWidget } from "@/components/merchant/support-chat-widget";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { DICTS, localDigits, type Dict, type Lang } from "@/lib/i18n";
import { cn, initials } from "@/lib/utils";
import { logoutAction } from "@/server/actions/auth";
import { setLanguageAction } from "@/server/actions/lang";
import { accessLevel, canAccessPath, hasModule, moduleForPath, type MemberAccess } from "@/lib/permissions";
import { WorkspaceSwitcher, type SwitchableWorkspace } from "@/components/app-shell/workspace-switcher";
import { WorkspaceTabGuard } from "@/components/app-shell/workspace-tab-guard";

type NavKey = keyof Dict["nav"];

interface NavItem {
  href: string;
  key: NavKey;
  icon: LucideIcon;
  exact?: boolean;
  badgeKey?: "unread" | "unseenOrders" | "unseenBookings" | "unrepliedComments" | "unreadAnnouncements" | "unseenTopups" | "pendingTopups" | "pendingSupport" | "bellCount";
  /** Optional business-type visibility gate for merchant nav items. */
  scope?: "products" | "services" | "creator" | "business";
  /** Gradient for the active icon chip. */
  tint: string;
}

interface NavSection {
  key: NavKey;
  items: NavItem[];
}

const MERCHANT_NAV: NavSection[] = [
  {
    key: "sectionMain",
    items: [
      { href: "/dashboard", key: "overview", icon: LayoutDashboard, exact: true, tint: "from-[#1f5bff] to-[#0a3ff0]" },
      { href: "/dashboard/inbox", key: "inbox", icon: Inbox, badgeKey: "unread", tint: "from-[#0ea5e9] to-[#1f5bff]" },
      { href: "/dashboard/comments", key: "comments", icon: MessageSquareText, badgeKey: "unrepliedComments", tint: "from-[#9b1cff] to-[#d946ef]" },
      { href: "/dashboard/products", key: "products", icon: Package, scope: "products", tint: "from-[#f59e0b] to-[#ff7a45]" },
      { href: "/dashboard/orders", key: "orders", icon: ReceiptText, badgeKey: "unseenOrders", scope: "products", tint: "from-[#10b981] to-[#22d3a6]" },
      { href: "/dashboard/services", key: "services", icon: Briefcase, scope: "services", tint: "from-[#0ea5e9] to-[#9b1cff]" },
      { href: "/dashboard/bookings", key: "bookings", icon: CalendarCheck2, badgeKey: "unseenBookings", scope: "services", tint: "from-[#10b981] to-[#0ea5e9]" },
      { href: "/dashboard/creator-resources", key: "creatorResources", icon: Sparkles, scope: "creator", tint: "from-[#f59e0b] to-[#ff4f8b]" },
    ],
  },
  {
    key: "sectionBilling",
    items: [
      { href: "/dashboard/topup", key: "topup", icon: Wallet, badgeKey: "unseenTopups", tint: "from-[#10b981] to-[#0ea5e9]" },
      { href: "/dashboard/credits", key: "credits", icon: Coins, tint: "from-[#f59e0b] to-[#ff4f8b]" },
    ],
  },
  {
    key: "sectionIntegrations",
    items: [
      { href: "/dashboard/channels", key: "channels", icon: Plug, tint: "from-[#1f5bff] to-[#9b1cff]" },
      { href: "/dashboard/developer-api", key: "developerApi", icon: Code2, scope: "business", tint: "from-[#06b6d4] to-[#3b82f6]" },
    ],
  },
  {
    key: "sectionSettings",
    items: [
      { href: "/dashboard/settings", key: "settings", icon: Settings, tint: "from-[#64748b] to-[#9b1cff]" },
      { href: "/dashboard/team", key: "team", icon: UsersRound, tint: "from-[#22d3a6] to-[#1f5bff]" },
      { href: "/dashboard/activity", key: "activity", icon: History, tint: "from-[#f59e0b] to-[#9b1cff]" },
      { href: "/dashboard/notifications", key: "notifications", icon: Bell, badgeKey: "bellCount", tint: "from-[#f59e0b] to-[#ff4f8b]" },
      { href: "/dashboard/announcements", key: "announcements", icon: Megaphone, badgeKey: "unreadAnnouncements", tint: "from-[#0ea5e9] to-[#9b1cff]" },
      { href: "/dashboard/account", key: "account", icon: UserRound, tint: "from-[#ff4f8b] to-[#9b1cff]" },
    ],
  },
];

const ADMIN_NAV: NavSection[] = [
  {
    key: "sectionPlatform",
    items: [
      { href: "/admin", key: "adminOverview", icon: LayoutDashboard, exact: true, tint: "from-[#1f5bff] to-[#0a3ff0]" },
      { href: "/admin/workspaces", key: "workspaces", icon: Building2, tint: "from-[#9b1cff] to-[#d946ef]" },
      { href: "/admin/users", key: "users", icon: UserSearch, tint: "from-[#0ea5e9] to-[#22d3a6]" },
      { href: "/admin/support", key: "supportChats", icon: MessageCircle, badgeKey: "pendingSupport", tint: "from-[#f59e0b] to-[#ef4444]" },
    ],
  },
  {
    key: "sectionBilling",
    items: [
      { href: "/admin/payments", key: "rfcpayPayments", icon: ReceiptText, tint: "from-[#0ea5e9] to-[#9b1cff]" },
      { href: "/admin/topups", key: "topupRequests", icon: Wallet, badgeKey: "pendingTopups", tint: "from-[#10b981] to-[#0ea5e9]" },
      { href: "/admin/billing", key: "billing", icon: CreditCard, tint: "from-[#10b981] to-[#22d3a6]" },
      { href: "/admin/credits", key: "creditLog", icon: History, tint: "from-[#f59e0b] to-[#ff4f8b]" },
      { href: "/admin/finance", key: "finance", icon: Calculator, tint: "from-[#22d3a6] to-[#9b1cff]" },
    ],
  },
  {
    key: "sectionAdminSystem",
    items: [
      { href: "/admin/notifications", key: "notifications", icon: Bell, badgeKey: "bellCount", tint: "from-[#f59e0b] to-[#ff4f8b]" },
      { href: "/admin/announcements", key: "announcements", icon: Megaphone, tint: "from-[#0ea5e9] to-[#9b1cff]" },
      { href: "/admin/media", key: "mediaLibrary", icon: Images, tint: "from-[#22d3ee] to-[#6366f1]" },
      { href: "/admin/ai-keys", key: "aiKeys", icon: KeyRound, tint: "from-[#f59e0b] to-[#1f5bff]" },
      { href: "/admin/settings", key: "adminSettings", icon: Settings, tint: "from-[#64748b] to-[#9b1cff]" },
      { href: "/admin/account", key: "account", icon: UserRound, tint: "from-[#ff4f8b] to-[#9b1cff]" },
    ],
  },
];

export interface ShellUser {
  name: string;
  email: string;
  image: string | null;
  isSuperAdmin: boolean;
  hasWorkspace: boolean;
}

export interface ShellWorkspace {
  id?: string;
  name: string;
  /** The signed-in member's role + modules here. Missing = full access (owner). */
  access?: MemberAccess;
  /** Every business this user belongs to; the header switcher shows when there are 2 or more. */
  switchable?: SwitchableWorkspace[];
  logoUrl?: string | null;
  freeCredits: number;
  paidCredits: number;
  businessType?: "PRODUCT_STORE" | "SERVICE_BUSINESS" | "BOTH" | "CONTENT_CREATOR";
}

export interface ShellSupportContact {
  supportPhone: string | null;
  whatsappNumber: string | null;
  telegramHandle: string | null;
  supportEmail: string | null;
  supportNote: string | null;
}

interface AppShellProps {
  variant: "merchant" | "admin";
  user: ShellUser;
  workspace?: ShellWorkspace;
  supportContact?: ShellSupportContact | null;
  unread?: number;
  unseenOrders?: number;
  unseenBookings?: number;
  unrepliedComments?: number;
  unreadAnnouncements?: number;
  unseenTopups?: number;
  pendingTopups?: number;
  pendingSupport?: number;
  /** Unread notifications (same as the bell). */
  bellCount?: number;
  lang: Lang;
  children: ReactNode;
}

function NavLinks({
  sections,
  access,
  businessType = "PRODUCT_STORE",
  unread,
  unseenOrders,
  unseenBookings,
  unrepliedComments,
  unreadAnnouncements,
  unseenTopups,
  pendingTopups,
  pendingSupport,
  bellCount,
  t,
  lang,
  onNavigate,
}: {
  sections: NavSection[];
  access?: MemberAccess;
  businessType?: "PRODUCT_STORE" | "SERVICE_BUSINESS" | "BOTH" | "CONTENT_CREATOR";
  unread: number;
  unseenOrders: number;
  unseenBookings: number;
  unrepliedComments: number;
  unreadAnnouncements: number;
  unseenTopups: number;
  pendingTopups: number;
  pendingSupport: number;
  bellCount: number;
  t: Dict;
  lang: Lang;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const showProducts = businessType === "PRODUCT_STORE" || businessType === "BOTH";
  const showServices = businessType === "SERVICE_BUSINESS" || businessType === "BOTH";
  const showCreator = businessType === "CONTENT_CREATOR";
  return (
    <nav className="flex flex-col gap-4">
      {sections
        .map((section) => ({
          ...section,
          items: section.items.filter((item) => {
            // A moderator only sees the modules the owner gave them (pages check it again on the server).
            if (access && !canAccessPath(access, item.href)) return false;
            if (item.scope === "products") return showProducts;
            if (item.scope === "services") return showServices;
            if (item.scope === "creator") return showCreator;
            if (item.scope === "business") return showProducts || showServices;
            return true;
          }),
        }))
        .filter((section) => section.items.length > 0)
        .map((section, idx) => (
        <div key={section.key} className={cn(idx > 0 && "border-t border-white/[0.06] pt-4")}>
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">{t.nav[section.key]}</p>
          <div className="flex flex-col gap-0.5">
            {section.items
              .map((item) => {
              const active = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium transition-all",
                    active
                      ? "bg-gradient-to-r from-white/[0.09] to-white/[0.02] text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.07)] [html.light_&]:from-[#0a7cff]/[0.1] [html.light_&]:to-[#0a7cff]/[0.03] [html.light_&]:!text-[#0b35c8] [html.light_&]:shadow-[inset_0_0_0_1px_rgb(10_124_255/0.18)]"
                      : "text-slate-400 hover:bg-white/[0.04] hover:text-white",
                  )}
                >
                  {active && <span className="absolute -left-4 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b from-[#0a7cff] to-[#0b35c8]" />}
                  <span
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors [&_svg]:h-[15px] [&_svg]:w-[15px]",
                      active ? cn("bg-gradient-to-br text-white shadow-md", item.tint) : "bg-white/[0.04] text-slate-400 group-hover:text-white",
                    )}
                  >
                    <Icon />
                  </span>
                  <span className="flex-1 truncate">
                    {item.key === "settings" && showCreator ? t.nav.creatorSettings : t.nav[item.key]}
                  </span>
                  {item.badgeKey === "unread" && unread > 0 && (
                    <span className="rounded-full bg-gradient-to-r from-[#ff4f8b] to-[#ff7a45] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                      {localDigits(unread > 99 ? "99+" : unread, lang)}
                    </span>
                  )}
                  {item.badgeKey === "unseenOrders" && unseenOrders > 0 && (
                    <span className="rounded-full bg-gradient-to-r from-[#10b981] to-[#0ea5e9] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                      {localDigits(unseenOrders > 99 ? "99+" : unseenOrders, lang)}
                    </span>
                  )}
                  {item.badgeKey === "unseenBookings" && unseenBookings > 0 && (
                    <span className="rounded-full bg-gradient-to-r from-[#10b981] to-[#0ea5e9] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                      {localDigits(unseenBookings > 99 ? "99+" : unseenBookings, lang)}
                    </span>
                  )}
                  {item.badgeKey === "unrepliedComments" && unrepliedComments > 0 && (
                    <span className="rounded-full bg-gradient-to-r from-[#f59e0b] to-[#ff7a45] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                      {localDigits(unrepliedComments > 99 ? "99+" : unrepliedComments, lang)}
                    </span>
                  )}
                  {item.badgeKey === "unreadAnnouncements" && unreadAnnouncements > 0 && (
                    <span className="rounded-full bg-gradient-to-r from-[#0ea5e9] to-[#9b1cff] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                      {localDigits(unreadAnnouncements > 99 ? "99+" : unreadAnnouncements, lang)}
                    </span>
                  )}
                  {item.badgeKey === "unseenTopups" && unseenTopups > 0 && (
                    <span className="rounded-full bg-gradient-to-r from-[#10b981] to-[#0ea5e9] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                      {localDigits(unseenTopups > 99 ? "99+" : unseenTopups, lang)}
                    </span>
                  )}
                  {item.badgeKey === "pendingTopups" && pendingTopups > 0 && (
                    <span className="rounded-full bg-gradient-to-r from-[#f59e0b] to-[#ff4f8b] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                      {localDigits(pendingTopups > 99 ? "99+" : pendingTopups, lang)}
                    </span>
                  )}
                  {item.badgeKey === "bellCount" && bellCount > 0 && (
                    <span className="rounded-full bg-gradient-to-r from-[#ff4f8b] to-[#ff7a45] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                      {localDigits(bellCount > 99 ? "99+" : bellCount, lang)}
                    </span>
                  )}
                  {item.badgeKey === "pendingSupport" && pendingSupport > 0 && (
                    <span className="rounded-full bg-gradient-to-r from-[#f59e0b] to-[#ef4444] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                      {localDigits(pendingSupport > 99 ? "99+" : pendingSupport, lang)}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function SupportContactMenu({ contact, lang }: { contact: ShellSupportContact; lang: Lang }) {
  const bn = lang === "bn";
  const hasAny = Boolean(contact.supportPhone || contact.whatsappNumber || contact.telegramHandle || contact.supportEmail);
  if (!hasAny) return null;

  const waDigits = contact.whatsappNumber?.replace(/\D/g, "");
  const tgUrl = contact.telegramHandle
    ? contact.telegramHandle.startsWith("http")
      ? contact.telegramHandle
      : contact.telegramHandle.startsWith("+")
        ? `https://t.me/${contact.telegramHandle}`
        : `https://t.me/${contact.telegramHandle.replace(/^@/, "")}`
    : null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title={bn ? "সাপোর্ট ও যোগাযোগ" : "Contact support"}
          className="flex h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.08] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Headset className="h-4 w-4 text-[#7db4ff]" />
          <span className="hidden sm:inline">{bn ? "সাপোর্ট" : "Support"}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 p-2">
        <div className="px-2 py-1.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <Headset className="h-3.5 w-3.5 text-[#7db4ff]" />
            {bn ? "সাপোর্ট ও যোগাযোগ" : "Contact support"}
          </p>
          {contact.supportNote && <p className="mt-0.5 text-[11px] text-slate-400">{contact.supportNote}</p>}
        </div>
        <DropdownMenuSeparator />
        {contact.supportPhone && (
          <DropdownMenuItem asChild>
            <a href={`tel:${contact.supportPhone}`}>
              <Phone className="h-4 w-4 text-sky-400" />
              <span className="font-mono text-xs">{contact.supportPhone}</span>
            </a>
          </DropdownMenuItem>
        )}
        {contact.whatsappNumber && waDigits && (
          <DropdownMenuItem asChild>
            <a href={`https://wa.me/${waDigits}`} target="_blank" rel="noreferrer">
              <WhatsappIcon className="h-4 w-4 text-[#25D366]" />
              <span className="font-mono text-xs">{contact.whatsappNumber}</span>
            </a>
          </DropdownMenuItem>
        )}
        {contact.telegramHandle && tgUrl && (
          <DropdownMenuItem asChild>
            <a href={tgUrl} target="_blank" rel="noreferrer">
              <Send className="h-4 w-4 text-sky-400" />
              <span className="text-xs">Telegram: @{contact.telegramHandle.replace(/^@/, "")}</span>
            </a>
          </DropdownMenuItem>
        )}
        {contact.supportEmail && (
          <DropdownMenuItem asChild>
            <a href={`mailto:${contact.supportEmail}`}>
              <Mail className="h-4 w-4 text-violet-400" />
              <span className="truncate text-xs">{contact.supportEmail}</span>
            </a>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SidebarBody({ variant, workspace, unread = 0, unseenOrders = 0, unseenBookings = 0, unrepliedComments = 0, unreadAnnouncements = 0, unseenTopups = 0, pendingTopups = 0, pendingSupport = 0, bellCount = 0, lang, onNavigate }: Pick<AppShellProps, "variant" | "workspace" | "unread" | "unseenOrders" | "unseenBookings" | "unrepliedComments" | "unreadAnnouncements" | "unseenTopups" | "pendingTopups" | "pendingSupport" | "bellCount" | "lang"> & { onNavigate?: () => void }) {
  const t = DICTS[lang];
  const sections = variant === "admin" ? ADMIN_NAV : MERCHANT_NAV;
  return (
    <div className="flex h-full flex-col">
      {/* Logo stays fixed; only the nav below scrolls. */}
      <div className="flex shrink-0 items-center justify-between px-5 pb-3 pt-5">
        <Logo href={variant === "admin" ? "/admin" : "/dashboard"} full />
        {variant === "admin" && (
          <span className="rounded-full bg-gradient-to-r from-[#ff4f8b] to-[#9b1cff] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">{t.bar.admin}</span>
        )}
      </div>
      {/* On small screens the header has no room for the business switcher, so it lives in the menu. */}
      {variant === "merchant" && workspace?.id && (workspace.switchable?.length ?? 0) > 1 && (
        <div className="shrink-0 px-4 pb-1 lg:hidden">
          <WorkspaceSwitcher activeId={workspace.id} workspaces={workspace.switchable!} lang={lang} block />
        </div>
      )}

      <div className="scrollbar-dark flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pb-4 pt-3">
        <NavLinks sections={sections} access={variant === "merchant" ? workspace?.access : undefined} businessType={workspace?.businessType} unread={unread} unseenOrders={unseenOrders} unseenBookings={unseenBookings} unrepliedComments={unrepliedComments} unreadAnnouncements={unreadAnnouncements} unseenTopups={unseenTopups} pendingTopups={pendingTopups} pendingSupport={pendingSupport} bellCount={bellCount} t={t} lang={lang} onNavigate={onNavigate} />
      </div>

      {/* Language switch stays pinned to the bottom; only the nav above scrolls. */}
      <div className="shrink-0 border-t border-white/[0.06] px-4 pb-4 pt-3">
        <LanguageToggle lang={lang} />
      </div>
    </div>
  );
}

function LanguageToggle({ lang }: { lang: Lang }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const choose = (next: Lang) => {
    if (next === lang) return;
    startTransition(async () => {
      await setLanguageAction(next);
      router.refresh();
    });
  };
  return (
    <div
      role="group"
      aria-label="Language"
      className={cn(
        "grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-white/[0.03] p-1 text-xs font-semibold",
        pending && "opacity-60",
      )}
    >
      {(["bn", "en"] as const).map((l) => {
        const active = lang === l;
        return (
          <button
            key={l}
            type="button"
            disabled={pending}
            aria-pressed={active}
            onClick={() => choose(l)}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-lg py-2 transition-all",
              active
                ? "bg-gradient-to-r from-[#0a7cff] to-[#0b35c8] text-white shadow-sm"
                : "text-slate-400 hover:bg-white/[0.04] hover:text-white",
            )}
          >
            <Languages className="h-3.5 w-3.5 opacity-80" />
            <span>{l === "bn" ? "বাংলা" : "English"}</span>
          </button>
        );
      })}
    </div>
  );
}

function CreditsMenu({ workspace, lang }: { workspace: ShellWorkspace; lang: Lang }) {
  const t = DICTS[lang];
  const total = workspace.freeCredits + workspace.paidCredits;
  const freePct = total > 0 ? Math.round((workspace.freeCredits / total) * 100) : 0;
  const fmt = (n: number) => localDigits(n.toLocaleString("en-US"), lang);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className={cn(
            "rgb-border flex items-center gap-2 rounded-full bg-[#0b0d14] py-1 pl-1 pr-2.5 text-sm font-semibold text-white transition-transform hover:scale-[1.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          )}
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#0a7cff] to-[#0b35c8]">
            <Coins className="h-3.5 w-3.5" />
          </span>
          <span className={cn("tabular-nums", total === 0 && "text-rose-400")}>{fmt(total)}</span>
          <span className="hidden text-xs font-medium text-slate-400 md:inline">{t.bar.credits}</span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 p-2">
        <div className="rounded-lg bg-gradient-to-br from-[#0a7cff]/20 to-[#0b35c8]/20 p-3">
          <p className="text-xs text-slate-300">{t.bar.creditsLeft}</p>
          <p className={cn("text-3xl font-semibold tabular-nums text-white", total === 0 && "text-rose-400")}>{fmt(total)}</p>
          <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full bg-[#22d3a6]" style={{ width: `${freePct}%` }} />
            <div className="h-full flex-1 bg-[#0a7cff]" />
          </div>
          <div className="mt-2 flex justify-between text-xs text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#22d3a6]" /> {fmt(workspace.freeCredits)} {t.bar.free}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#0a7cff]" /> {fmt(workspace.paidCredits)} {t.bar.paid}
            </span>
          </div>
        </div>
        {/* Moderators without billing see the balance only, with no link to the ledger or top-up. */}
        {(!workspace.access || hasModule(workspace.access, "billing")) && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/dashboard/credits">
                <CreditCard /> {t.bar.viewLedger}
              </Link>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AccountMenu({ user, variant, lang, access }: { user: ShellUser; variant: "merchant" | "admin"; lang: Lang; access?: MemberAccess }) {
  const t = DICTS[lang];
  const [pending, startTransition] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] p-0.5 pr-2 transition-colors hover:bg-white/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="rounded-full bg-gradient-to-br from-[#0a7cff] to-[#0b35c8] p-[1.5px]">
            <Avatar className="h-7 w-7 border-2 border-[#0b0d14]">
              {user.image && <AvatarImage src={user.image} alt="" referrerPolicy="no-referrer" />}
              <AvatarFallback className="bg-[#151826] text-[11px] text-white">{initials(user.name)}</AvatarFallback>
            </Avatar>
          </span>
          <span className="hidden max-w-[120px] truncate text-sm font-medium text-white md:block">{user.name.split(" ")[0]}</span>
          <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 md:block" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <p className="text-sm font-semibold text-white">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {(variant === "admin" || user.hasWorkspace) && (
          <DropdownMenuItem asChild>
            <Link href={variant === "admin" ? "/admin/account" : "/dashboard/account"}>
              <UserRound /> {t.bar.account}
            </Link>
          </DropdownMenuItem>
        )}
        {variant === "merchant" && (!access || hasModule(access, "settings")) && (
          <DropdownMenuItem asChild>
            <Link href="/dashboard/settings">
              <Settings /> {t.bar.business}
            </Link>
          </DropdownMenuItem>
        )}
        {user.isSuperAdmin && variant === "merchant" && (
          <DropdownMenuItem asChild>
            <Link href="/admin">
              <ShieldCheck /> {t.bar.adminPanel}
            </Link>
          </DropdownMenuItem>
        )}
        {variant === "admin" && user.hasWorkspace && (
          <DropdownMenuItem asChild>
            <Link href="/dashboard">
              <Store /> {t.bar.merchant}
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive disabled={pending} onSelect={() => startTransition(() => logoutAction())}>
          <LogOut /> {t.bar.logout}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function TopBar(
  props: Omit<AppShellProps, "children"> & {
    onMenu: ReactNode;
    onUnreadChange?: (count: number) => void;
    onUnseenOrdersChange?: (count: number) => void;
    onUnseenBookingsChange?: (count: number) => void;
    onUnrepliedCommentsChange?: (count: number) => void;
    onUnreadAnnouncementsChange?: (count: number) => void;
    onUnseenTopupsChange?: (count: number) => void;
    onPendingTopupsChange?: (count: number) => void;
    onPendingSupportChange?: (count: number) => void;
    onBellCountChange?: (count: number) => void;
    onAiOrderCreated?: () => void;
    onAiBookingCreated?: () => void;
  },
) {
  const { variant, user, workspace, supportContact, lang, onMenu, onUnreadChange, onUnseenOrdersChange, onUnseenBookingsChange, onUnrepliedCommentsChange, onUnreadAnnouncementsChange, onUnseenTopupsChange, onPendingTopupsChange, onPendingSupportChange, onBellCountChange, onAiOrderCreated, onAiBookingCreated } = props;
  const t = DICTS[lang];
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#06070b]/75 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-10">
        <div className="flex items-center gap-2 lg:hidden">
          {onMenu}
          <Logo href={variant === "admin" ? "/admin" : "/dashboard"} className="[&>span:last-child]:hidden sm:[&>span:last-child]:inline" />
        </div>
        <div className="hidden min-w-0 items-center gap-2 text-sm lg:flex">
          {variant === "admin" ? (
            <span className="flex items-center gap-2 font-medium text-white">
              <ShieldCheck className="h-4 w-4 text-[#a78bff]" /> {t.bar.adminPanel}
            </span>
          ) : (
            workspace?.id && (workspace.switchable?.length ?? 0) > 1 ? (
              <WorkspaceSwitcher activeId={workspace.id} workspaces={workspace.switchable!} lang={lang} />
            ) : (
              <span className="flex min-w-0 items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                <span className="truncate font-medium text-white">{workspace?.name}</span>
              </span>
            )
          )}
        </div>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          {variant === "admin" && (
            <AdminAlertWatcher
              lang={lang}
              onPendingTopupsChange={onPendingTopupsChange}
              onPendingSupportChange={onPendingSupportChange}
              onBellCountChange={onBellCountChange}
            />
          )}
          {variant === "merchant" && (
            <HumanAlertWatcher
              lang={lang}
              onUnreadChange={onUnreadChange}
              onUnseenOrdersChange={onUnseenOrdersChange}
              onUnseenBookingsChange={onUnseenBookingsChange}
              onUnrepliedCommentsChange={onUnrepliedCommentsChange}
              onUnreadAnnouncementsChange={onUnreadAnnouncementsChange}
              onUnseenTopupsChange={onUnseenTopupsChange}
              onAiOrderCreated={onAiOrderCreated}
              onAiBookingCreated={onAiBookingCreated}
              onBellCountChange={onBellCountChange}
            />
          )}
          <ThemeSwitcher lang={lang} />
          {variant === "merchant" && supportContact && <SupportContactMenu contact={supportContact} lang={lang} />}
          {variant === "merchant" && workspace && <CreditsMenu workspace={workspace} lang={lang} />}
          <AccountMenu user={user} variant={variant} lang={lang} access={workspace?.access} />
        </div>
      </div>
    </header>
  );
}

export function AppShell(props: AppShellProps) {
  const pathname = usePathname();
  const onOrdersPage = pathname === "/dashboard/orders" || pathname.startsWith("/dashboard/orders/");
  const onBookingsPage = pathname === "/dashboard/bookings" || pathname.startsWith("/dashboard/bookings/");
  const onCommentsPage = pathname === "/dashboard/comments" || pathname.startsWith("/dashboard/comments/");
  const onAnnouncementsPage = pathname === "/dashboard/announcements" || pathname.startsWith("/dashboard/announcements/");
  const onTopupPage = pathname === "/dashboard/topup" || pathname.startsWith("/dashboard/topup/");
  const pageModule = moduleForPath(pathname);
  const viewOnlyHere =
    props.variant === "merchant" && !!props.workspace?.access && !!pageModule && accessLevel(props.workspace.access, pageModule) === "view";
  const [open, setOpen] = useState(false);
  const [liveUnread, setLiveUnread] = useState(props.unread ?? 0);
  const [liveUnseenOrders, setLiveUnseenOrders] = useState(props.unseenOrders ?? 0);
  const [liveUnseenBookings, setLiveUnseenBookings] = useState(props.unseenBookings ?? 0);
  const [liveUnrepliedComments, setLiveUnrepliedComments] = useState(props.unrepliedComments ?? 0);
  const [liveUnreadAnnouncements, setLiveUnreadAnnouncements] = useState(props.unreadAnnouncements ?? 0);
  const [liveUnseenTopups, setLiveUnseenTopups] = useState(props.unseenTopups ?? 0);
  const [livePendingTopups, setLivePendingTopups] = useState(props.pendingTopups ?? 0);
  const [livePendingSupport, setLivePendingSupport] = useState(props.pendingSupport ?? 0);
  const [liveBellCount, setLiveBellCount] = useState(props.bellCount ?? 0);
  useEffect(() => {
    setLiveBellCount(props.bellCount ?? 0);
  }, [props.bellCount]);
  useEffect(() => {
    setLiveUnread(props.unread ?? 0);
  }, [props.unread]);
  useEffect(() => {
    setLiveUnrepliedComments(props.unrepliedComments ?? 0);
  }, [props.unrepliedComments]);
  useEffect(() => {
    setLiveUnreadAnnouncements(props.unreadAnnouncements ?? 0);
  }, [props.unreadAnnouncements]);
  useEffect(() => {
    setLiveUnseenTopups(props.unseenTopups ?? 0);
  }, [props.unseenTopups]);
  useEffect(() => {
    setLivePendingTopups(props.pendingTopups ?? 0);
  }, [props.pendingTopups]);
  useEffect(() => {
    setLivePendingSupport(props.pendingSupport ?? 0);
  }, [props.pendingSupport]);
  useEffect(() => {
    if (onOrdersPage) setLiveUnseenOrders(0);
  }, [onOrdersPage]);
  useEffect(() => {
    if (onBookingsPage) setLiveUnseenBookings(0);
  }, [onBookingsPage]);
  useEffect(() => {
    if (onCommentsPage) setLiveUnrepliedComments(0);
  }, [onCommentsPage]);
  useEffect(() => {
    if (onAnnouncementsPage) setLiveUnreadAnnouncements(0);
  }, [onAnnouncementsPage]);
  useEffect(() => {
    if (onTopupPage) setLiveUnseenTopups(0);
  }, [onTopupPage]);
  const t = DICTS[props.lang];
  const effectiveUnread = liveUnread;
  const effectiveUnseenOrders = onOrdersPage ? 0 : liveUnseenOrders;
  const effectiveUnseenBookings = onBookingsPage ? 0 : liveUnseenBookings;
  const effectiveUnrepliedComments = onCommentsPage ? 0 : liveUnrepliedComments;
  const effectiveUnreadAnnouncements = onAnnouncementsPage ? 0 : liveUnreadAnnouncements;
  const effectiveUnseenTopups = onTopupPage ? 0 : liveUnseenTopups;
  const menu = (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          aria-label={t.bar.menu}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white hover:bg-white/[0.08]"
        >
          <Menu className="h-4 w-4" />
        </button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 border-white/[0.06] bg-[#07080d] p-0 text-white [&>button]:text-white">
        <SheetHeader className="sr-only">
          <SheetTitle>Navigation</SheetTitle>
          <SheetDescription>Main navigation</SheetDescription>
        </SheetHeader>
        <SidebarBody {...props} unread={effectiveUnread} unseenOrders={effectiveUnseenOrders} unseenBookings={effectiveUnseenBookings} unrepliedComments={effectiveUnrepliedComments} unreadAnnouncements={effectiveUnreadAnnouncements} unseenTopups={effectiveUnseenTopups} pendingTopups={livePendingTopups} pendingSupport={livePendingSupport} bellCount={liveBellCount} onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );

  return (
    <div lang={props.lang} className="app-backdrop relative min-h-screen lg:flex">
      <SessionKeepAlive />
      <aside className="hidden border-r border-white/[0.06] bg-[#07080d]/80 backdrop-blur-xl lg:sticky lg:top-0 lg:block lg:h-screen lg:w-[264px] lg:shrink-0">
        <SidebarBody {...props} unread={effectiveUnread} unseenOrders={effectiveUnseenOrders} unseenBookings={effectiveUnseenBookings} unrepliedComments={effectiveUnrepliedComments} unreadAnnouncements={effectiveUnreadAnnouncements} unseenTopups={effectiveUnseenTopups} pendingTopups={livePendingTopups} pendingSupport={livePendingSupport} bellCount={liveBellCount} />
      </aside>
      <div className="min-w-0 flex-1">
        <TopBar
          {...props}
          onMenu={menu}
          onUnreadChange={setLiveUnread}
          onUnseenOrdersChange={(count) => setLiveUnseenOrders(onOrdersPage ? 0 : count)}
          onUnseenBookingsChange={(count) => setLiveUnseenBookings(onBookingsPage ? 0 : count)}
          onUnrepliedCommentsChange={(count) => setLiveUnrepliedComments(onCommentsPage ? 0 : count)}
          onUnreadAnnouncementsChange={(count) => setLiveUnreadAnnouncements(onAnnouncementsPage ? 0 : count)}
          onUnseenTopupsChange={(count) => setLiveUnseenTopups(onTopupPage ? 0 : count)}
          onPendingTopupsChange={setLivePendingTopups}
          onPendingSupportChange={setLivePendingSupport}
          onBellCountChange={setLiveBellCount}
          onAiOrderCreated={() => {
            if (!onOrdersPage) setLiveUnseenOrders((prev) => prev + 1);
          }}
          onAiBookingCreated={() => {
            if (!onBookingsPage) setLiveUnseenBookings((prev) => prev + 1);
          }}
        />
        <main className="mx-auto w-full min-w-0 max-w-[1400px] px-3 pb-20 pt-5 sm:px-6 sm:py-6 lg:px-10 lg:py-8">
          {viewOnlyHere && (
            <div className="relative mb-5 flex items-center gap-3 overflow-hidden rounded-2xl border border-amber-400/20 bg-gradient-to-r from-amber-500/[0.12] via-amber-500/[0.05] to-transparent px-4 py-3 shadow-[0_8px_30px_-16px_rgb(245_158_11/0.6)]">
              <span className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-amber-300 to-orange-500" aria-hidden />
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-md">
                <Eye className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-amber-100">{props.lang === "bn" ? "শুধু দেখার অনুমতি" : "View-only access"}</p>
                <p className="text-xs text-amber-100/70">
                  {props.lang === "bn"
                    ? "এই পেজে আপনি সব দেখতে পারবেন, কিন্তু কিছু বদলাতে পারবেন না। দরকার হলে মালিককে পূর্ণ অনুমতি দিতে বলুন।"
                    : "You can see everything on this page but can't change anything. Ask the owner for full access if you need it."}
                </p>
              </div>
            </div>
          )}
          {props.children}
        </main>
      </div>
      {props.variant === "merchant" && <SupportChatWidget lang={props.lang} />}
      {props.variant === "merchant" && props.workspace?.id && <WorkspaceTabGuard workspaceId={props.workspace.id} lang={props.lang} />}
    </div>
  );
}
