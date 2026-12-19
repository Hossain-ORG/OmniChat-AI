"use client";

import Link from "next/link";
import { useTransition } from "react";
import { ChevronDown, LayoutDashboard, LogOut, UserRound } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { initials } from "@/lib/utils";
import { logoutAction } from "@/server/actions/auth";
import { tr, type Lang } from "./ui";

export type HomeViewer = {
  name: string;
  email: string;
  image: string | null;
  /** Where "ড্যাশবোর্ড" goes: /dashboard for merchants, /admin for platform admins. */
  dashboardHref: string;
  /** Account page, only for users with a workspace. */
  accountHref: string | null;
};

/** Profile button for the landing nav when the visitor is logged in. */
export function HomeUserMenu({ viewer, lang }: { viewer: HomeViewer; lang: Lang }) {
  const [pending, startTransition] = useTransition();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={tr(lang, "Profile menu", "প্রোফাইল মেনু")}
          className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] p-1 pr-3 transition-colors hover:bg-white/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="rounded-full bg-gradient-to-br from-[#0a7cff] to-[#0b35c8] p-[2px]">
            <Avatar className="h-8 w-8 border-2 border-[#0b0c10]">
              {viewer.image ? <AvatarImage src={viewer.image} alt="" referrerPolicy="no-referrer" /> : null}
              <AvatarFallback className="bg-[#151826] text-[12px] text-white">{initials(viewer.name)}</AvatarFallback>
            </Avatar>
          </span>
          <span className="hidden max-w-[120px] truncate text-sm font-medium text-white sm:block">{viewer.name.split(" ")[0]}</span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate text-sm font-semibold text-white">{viewer.name}</p>
          <p className="truncate text-xs text-muted-foreground">{viewer.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={viewer.dashboardHref}>
            <LayoutDashboard /> {tr(lang, "Dashboard", "ড্যাশবোর্ড")}
          </Link>
        </DropdownMenuItem>
        {viewer.accountHref ? (
          <DropdownMenuItem asChild>
            <Link href={viewer.accountHref}>
              <UserRound /> {tr(lang, "Account", "অ্যাকাউন্ট")}
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive disabled={pending} onSelect={() => startTransition(() => logoutAction())}>
          <LogOut /> {tr(lang, "Log out", "লগ আউট")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
