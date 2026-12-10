"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import {
  Activity,
  Building2,
  ChevronDown,
  Coins,
  CreditCard,
  History,
  Inbox,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  MessageSquareText,
  Package,
  Plug,
  Plus,
  ReceiptText,
  Settings,
  ShieldCheck,
  Store,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { HumanAlertWatcher } from "@/components/app-shell/human-alert-watcher";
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
import { addTestCreditsAction } from "@/server/actions/channels";
import { setLanguageAction } from "@/server/actions/lang";

type NavKey = keyof Dict["nav"];

interface NavItem {
  href: string;
  key: NavKey;
  icon: LucideIcon;
  exact?: boolean;
  badgeKey?: "unread" | "unseenOrders" | "unrepliedComments";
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
      { href: "/dashboard", key: "overview", icon: LayoutDashboard, exact: true, tint: "from-[#1a7bff] to-[#5b5bff]" },
      { href: "/dashboard/inbox", key: "inbox", icon: Inbox, badgeKey: "unread", tint: "from-[#0ea5e9] to-[#1a7bff]" },
      { href: "/dashboard/comments", key: "comments", icon: MessageSquareText, badgeKey: "unrepliedComments", tint: "from-[#8b5cff] to-[#d946ef]" },
      { href: "/dashboard/orders", key: "orders", icon: ReceiptText, badgeKey: "unseenOrders", tint: "from-[#10b981] to-[#22d3a6]" },
      { href: "/dashboard/products", key: "products", icon: Package, tint: "from-[#f59e0b] to-[#ff7a45]" },
    ],
  },
  {
    key: "sectionManage",
    items: [
      { href: "/dashboard/channels", key: "channels", icon: Plug, tint: "from-[#1a7bff] to-[#8b5cff]" },
      { href: "/dashboard/credits", key: "credits", icon: Coins, tint: "from-[#f59e0b] to-[#ff4f8b]" },
      { href: "/dashboard/settings", key: "settings", icon: Settings, tint: "from-[#64748b] to-[#8b5cff]" },
      { href: "/dashboard/account", key: "account", icon: UserRound, tint: "from-[#ff4f8b] to-[#8b5cff]" },
    ],
  },
];

const ADMIN_NAV: NavSection[] = [
  {
    key: "sectionPlatform",
    items: [
      { href: "/admin", key: "adminOverview", icon: Activity, exact: true, tint: "from-[#1a7bff] to-[#5b5bff]" },
      { href: "/admin/workspaces", key: "workspaces", icon: Building2, tint: "from-[#8b5cff] to-[#d946ef]" },
      { href: "/admin/orders", key: "globalOrders", icon: ReceiptText, tint: "from-[#10b981] to-[#22d3a6]" },
      { href: "/admin/conversations", key: "liveConversations", icon: MessageCircle, tint: "from-[#0ea5e9] to-[#1a7bff]" },
      { href: "/admin/credits", key: "creditLog", icon: History, tint: "from-[#f59e0b] to-[#ff4f8b]" },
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
  name: string;
  logoUrl?: string | null;
  freeCredits: number;
  paidCredits: number;
}

interface AppShellProps {
  variant: "merchant" | "admin";
  user: ShellUser;
  workspace?: ShellWorkspace;
  unread?: number;
  unseenOrders?: number;
  unrepliedComments?: number;
  lang: Lang;
  allowTestCredits?: boolean;
  children: ReactNode;
}

function NavLinks({
  sections,
  unread,
  unseenOrders,
  unrepliedComments,
  t,
  lang,
  onNavigate,
}: {
  sections: NavSection[];
  unread: number;
  unseenOrders: number;
  unrepliedComments: number;
  t: Dict;
  lang: Lang;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-5">
      {sections.map((section) => (
        <div key={section.key}>
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">{t.nav[section.key]}</p>
          <div className="flex flex-col gap-0.5">
            {section.items.map((item) => {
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
                      ? "bg-gradient-to-r from-white/[0.09] to-white/[0.02] text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.07)]"
                      : "text-slate-400 hover:bg-white/[0.04] hover:text-white",
                  )}
                >
                  {active && <span className="absolute -left-4 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b from-[#1a7bff] via-[#8b5cff] to-[#ff4f8b]" />}
                  <span
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors [&_svg]:h-[15px] [&_svg]:w-[15px]",
                      active ? cn("bg-gradient-to-br text-white shadow-md", item.tint) : "bg-white/[0.04] text-slate-400 group-hover:text-white",
                    )}
                  >
                    <Icon />
                  </span>
                  <span className="flex-1 truncate">{t.nav[item.key]}</span>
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
                  {item.badgeKey === "unrepliedComments" && unrepliedComments > 0 && (
                    <span className="rounded-full bg-gradient-to-r from-[#f59e0b] to-[#ff7a45] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                      {localDigits(unrepliedComments > 99 ? "99+" : unrepliedComments, lang)}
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

function SidebarBody({ variant, unread = 0, unseenOrders = 0, unrepliedComments = 0, lang, onNavigate }: Pick<AppShellProps, "variant" | "workspace" | "unread" | "unseenOrders" | "unrepliedComments" | "lang"> & { onNavigate?: () => void }) {
  const t = DICTS[lang];
  const sections = variant === "admin" ? ADMIN_NAV : MERCHANT_NAV;
  return (
    <div className="scrollbar-dark flex h-full flex-col gap-6 overflow-y-auto p-4">
      <div className="flex items-center justify-between px-1 pt-1">
        <Logo href={variant === "admin" ? "/admin" : "/dashboard"} dark />
        {variant === "admin" && (
          <span className="rounded-full bg-gradient-to-r from-[#ff4f8b] to-[#8b5cff] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">{t.bar.admin}</span>
        )}
      </div>

      <NavLinks sections={sections} unread={unread} unseenOrders={unseenOrders} unrepliedComments={unrepliedComments} t={t} lang={lang} onNavigate={onNavigate} />

      <div className="mt-auto border-t border-white/[0.06] pt-4">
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
                ? "bg-gradient-to-r from-[#4f46e5] to-[#7c3aed] text-white shadow-sm"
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

function CreditsMenu({ workspace, lang, allowTestCredits }: { workspace: ShellWorkspace; lang: Lang; allowTestCredits?: boolean }) {
  const t = DICTS[lang];
  const [pending, startTransition] = useTransition();
  const router = useRouter();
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
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#f59e0b] to-[#ff4f8b]">
            <Coins className="h-3.5 w-3.5" />
          </span>
          <span className={cn("tabular-nums", total === 0 && "text-rose-400")}>{fmt(total)}</span>
          <span className="hidden text-xs font-medium text-slate-400 md:inline">{t.bar.credits}</span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 p-2">
        <div className="rounded-lg bg-gradient-to-br from-[#1a7bff]/20 via-[#8b5cff]/15 to-[#ff4f8b]/15 p-3">
          <p className="text-xs text-slate-300">{t.bar.creditsLeft}</p>
          <p className={cn("text-3xl font-semibold tabular-nums text-white", total === 0 && "text-rose-400")}>{fmt(total)}</p>
          <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full bg-[#22d3a6]" style={{ width: `${freePct}%` }} />
            <div className="h-full flex-1 bg-[#8b5cff]" />
          </div>
          <div className="mt-2 flex justify-between text-xs text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#22d3a6]" /> {fmt(workspace.freeCredits)} {t.bar.free}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#8b5cff]" /> {fmt(workspace.paidCredits)} {t.bar.paid}
            </span>
          </div>
        </div>
        <p className="px-1 py-2 text-[11px] leading-relaxed text-slate-400">{t.bar.creditsHint}</p>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/dashboard/credits">
            <CreditCard /> {t.bar.viewLedger}
          </Link>
        </DropdownMenuItem>
        {allowTestCredits && (
          <DropdownMenuItem
            disabled={pending}
            onSelect={(e) => {
              e.preventDefault();
              startTransition(async () => {
                const res = await addTestCreditsAction();
                if (res.ok) toast.success(res.message ?? "Credits added");
                else toast.error(res.message);
                router.refresh();
              });
            }}
          >
            <Plus /> {t.bar.addTest}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AccountMenu({ user, variant, lang }: { user: ShellUser; variant: "merchant" | "admin"; lang: Lang }) {
  const t = DICTS[lang];
  const [pending, startTransition] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] p-0.5 pr-2 transition-colors hover:bg-white/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="rounded-full bg-gradient-to-br from-[#1a7bff] via-[#8b5cff] to-[#ff4f8b] p-[1.5px]">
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
        {user.hasWorkspace && (
          <DropdownMenuItem asChild>
            <Link href="/dashboard/account">
              <UserRound /> {t.bar.account}
            </Link>
          </DropdownMenuItem>
        )}
        {variant === "merchant" && (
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
    onUnrepliedCommentsChange?: (count: number) => void;
    onAiOrderCreated?: () => void;
  },
) {
  const { variant, user, workspace, lang, allowTestCredits, onMenu, onUnreadChange, onUnseenOrdersChange, onUnrepliedCommentsChange, onAiOrderCreated } = props;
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
            <span className="flex min-w-0 items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              <span className="truncate font-medium text-white">{workspace?.name}</span>
            </span>
          )}
        </div>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          {variant === "merchant" && (
            <HumanAlertWatcher
              lang={lang}
              onUnreadChange={onUnreadChange}
              onUnseenOrdersChange={onUnseenOrdersChange}
              onUnrepliedCommentsChange={onUnrepliedCommentsChange}
              onAiOrderCreated={onAiOrderCreated}
            />
          )}
          {variant === "merchant" && workspace && <CreditsMenu workspace={workspace} lang={lang} allowTestCredits={allowTestCredits} />}
          <AccountMenu user={user} variant={variant} lang={lang} />
        </div>
      </div>
    </header>
  );
}

export function AppShell(props: AppShellProps) {
  const pathname = usePathname();
  const onOrdersPage = pathname === "/dashboard/orders" || pathname.startsWith("/dashboard/orders/");
  const onCommentsPage = pathname === "/dashboard/comments" || pathname.startsWith("/dashboard/comments/");
  const [open, setOpen] = useState(false);
  const [liveUnread, setLiveUnread] = useState(props.unread ?? 0);
  const [liveUnseenOrders, setLiveUnseenOrders] = useState(props.unseenOrders ?? 0);
  const [liveUnrepliedComments, setLiveUnrepliedComments] = useState(props.unrepliedComments ?? 0);
  useEffect(() => {
    setLiveUnread(props.unread ?? 0);
  }, [props.unread]);
  useEffect(() => {
    setLiveUnrepliedComments(props.unrepliedComments ?? 0);
  }, [props.unrepliedComments]);
  useEffect(() => {
    if (onOrdersPage) setLiveUnseenOrders(0);
  }, [onOrdersPage]);
  useEffect(() => {
    if (onCommentsPage) setLiveUnrepliedComments(0);
  }, [onCommentsPage]);
  const t = DICTS[props.lang];
  const effectiveUnread = liveUnread;
  const effectiveUnseenOrders = onOrdersPage ? 0 : liveUnseenOrders;
  const effectiveUnrepliedComments = onCommentsPage ? 0 : liveUnrepliedComments;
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
        <SidebarBody {...props} unread={effectiveUnread} unseenOrders={effectiveUnseenOrders} unrepliedComments={effectiveUnrepliedComments} onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );

  return (
    <div lang={props.lang} className="app-backdrop relative min-h-screen lg:flex">
      <aside className="hidden border-r border-white/[0.06] bg-[#07080d]/80 backdrop-blur-xl lg:sticky lg:top-0 lg:block lg:h-screen lg:w-[264px] lg:shrink-0">
        <SidebarBody {...props} unread={effectiveUnread} unseenOrders={effectiveUnseenOrders} unrepliedComments={effectiveUnrepliedComments} />
      </aside>
      <div className="min-w-0 flex-1">
        <TopBar
          {...props}
          onMenu={menu}
          onUnreadChange={setLiveUnread}
          onUnseenOrdersChange={(count) => setLiveUnseenOrders(onOrdersPage ? 0 : count)}
          onUnrepliedCommentsChange={(count) => setLiveUnrepliedComments(onCommentsPage ? 0 : count)}
          onAiOrderCreated={() => {
            if (!onOrdersPage) setLiveUnseenOrders((prev) => prev + 1);
          }}
        />
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-10 lg:py-8">{props.children}</main>
      </div>
    </div>
  );
}
