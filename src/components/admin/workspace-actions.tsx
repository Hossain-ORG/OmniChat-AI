"use client";

import { useState } from "react";
import Link from "next/link";
import { Ban, CircleCheck, Coins, Eye, Minus, MoreHorizontal } from "lucide-react";
import type { WorkspaceStatus } from "@prisma/client";
import type { Lang } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CreditAdjustDialog } from "@/components/admin/credit-adjust-dialog";
import { WorkspaceStatusDialog } from "@/components/admin/workspace-status-dialog";

export interface AdminWorkspaceRef {
  id: string;
  name: string;
  status: WorkspaceStatus;
  freeCredits: number;
  paidCredits: number;
}

/** Row action menu for the admin workspaces table. */
export function WorkspaceRowActions({ workspace, lang = "en" }: { workspace: AdminWorkspaceRef; lang?: Lang }) {
  const bn = lang === "bn";
  const [creditOpen, setCreditOpen] = useState(false);
  const [direction, setDirection] = useState<"GRANT" | "DEDUCT">("GRANT");
  const [statusOpen, setStatusOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={bn ? `${workspace.name}-এর অ্যাকশন` : `Actions for ${workspace.name}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem asChild>
            <Link href={`/admin/workspaces/${workspace.id}`}>
              <Eye /> {bn ? "বিস্তারিত দেখুন" : "Inspect details"}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              setDirection("GRANT");
              setCreditOpen(true);
            }}
          >
            <Coins /> {bn ? "ক্রেডিট যোগ করুন" : "Grant credits"}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              setDirection("DEDUCT");
              setCreditOpen(true);
            }}
          >
            <Minus /> {bn ? "ক্রেডিট কাটুন" : "Deduct credits"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive={workspace.status === "ACTIVE"} onSelect={() => setStatusOpen(true)}>
            {workspace.status === "ACTIVE" ? <Ban /> : <CircleCheck />}
            {workspace.status === "ACTIVE" ? (bn ? "সাসপেন্ড করুন" : "Suspend") : (bn ? "আবার সক্রিয় করুন" : "Re-activate")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <CreditAdjustDialog key={direction} workspace={workspace} open={creditOpen} onOpenChange={setCreditOpen} defaultDirection={direction} lang={lang} />
      <WorkspaceStatusDialog workspace={workspace} open={statusOpen} onOpenChange={setStatusOpen} lang={lang} />
    </>
  );
}

/** Prominent buttons for the workspace detail page header. */
export function WorkspaceHeaderActions({ workspace, lang = "en" }: { workspace: AdminWorkspaceRef; lang?: Lang }) {
  const bn = lang === "bn";
  const [creditOpen, setCreditOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setCreditOpen(true)}>
        <Coins /> {bn ? "ক্রেডিট সমন্বয় করুন" : "Adjust credits"}
      </Button>
      <Button variant={workspace.status === "ACTIVE" ? "outline" : "success"} onClick={() => setStatusOpen(true)}>
        {workspace.status === "ACTIVE" ? <Ban /> : <CircleCheck />}
        {workspace.status === "ACTIVE" ? (bn ? "সাসপেন্ড করুন" : "Suspend") : (bn ? "আবার সক্রিয় করুন" : "Re-activate")}
      </Button>
      <CreditAdjustDialog workspace={workspace} open={creditOpen} onOpenChange={setCreditOpen} lang={lang} />
      <WorkspaceStatusDialog workspace={workspace} open={statusOpen} onOpenChange={setStatusOpen} lang={lang} />
    </>
  );
}
