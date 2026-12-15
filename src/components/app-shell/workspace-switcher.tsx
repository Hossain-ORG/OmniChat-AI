"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronsUpDown, Loader2, Store } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { switchWorkspaceAction } from "@/server/actions/team";
import { announceWorkspace } from "@/components/app-shell/workspace-tab-guard";

export interface SwitchableWorkspace {
  id: string;
  name: string;
  role: "OWNER" | "MODERATOR";
}

/** Header switcher for people who belong to 2 or more businesses (owner of one, moderator of others). */
export function WorkspaceSwitcher({
  activeId,
  workspaces,
  lang,
  block = false,
}: {
  activeId: string;
  workspaces: SwitchableWorkspace[];
  lang: Lang;
  block?: boolean;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const active = workspaces.find((w) => w.id === activeId) ?? workspaces[0];
  const roleLabel = (r: SwitchableWorkspace["role"]) => (r === "OWNER" ? (bn ? "মালিক" : "Owner") : bn ? "মডারেটর" : "Moderator");

  function choose(id: string) {
    if (id === activeId || pending) return;
    startTransition(async () => {
      const result = await switchWorkspaceAction({ workspaceId: id });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      announceWorkspace(id);
      toast.success(result.message ?? (bn ? "ব্যবসা বদলানো হয়েছে" : "Business switched"));
      // The current page may not be open to this member in the other business.
      router.push("/dashboard");
      router.refresh();
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={pending}
          className={cn(
            "flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-left text-sm text-white transition-colors hover:bg-white/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            block ? "w-full" : "max-w-[320px]",
          )}
        >
          {pending ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Store className="h-4 w-4 shrink-0 text-[#7db4ff]" />}
          <span className="min-w-0 flex-1 truncate font-medium">{active?.name}</span>
          <span className="shrink-0 text-xs text-slate-400">· {active ? roleLabel(active.role) : ""}</span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[min(18rem,calc(100vw-2rem))]">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{bn ? "ব্যবসা বদলান" : "Switch business"}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {workspaces.map((w) => (
          <DropdownMenuItem key={w.id} onSelect={() => choose(w.id)} className="gap-2">
            <Check className={cn("h-4 w-4", w.id === activeId ? "opacity-100" : "opacity-0")} />
            <span className="min-w-0 flex-1 truncate">{w.name}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{roleLabel(w.role)}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
