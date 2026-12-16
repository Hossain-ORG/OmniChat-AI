"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Layers, MoreHorizontal, RotateCcw, Trash2 } from "lucide-react";
import type { UserStatus } from "@prisma/client";
import { toast } from "@/lib/toast";
import type { Lang } from "@/lib/i18n";
import { MAX_WORKSPACES_PER_USER } from "@/lib/account-lifecycle";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { adminPurgeAccountAction, adminRestoreAccountAction, setWorkspaceLimitAction } from "@/server/actions/admin";
import { NumberInput } from "@/components/shared/number-input";
import { Loader2 } from "lucide-react";

/** Admin users table: restore / purge a deleted account, change how many workspaces it may be in. */
export function UserRowActions({
  user,
  lang,
}: {
  user: { id: string; email: string; status: UserStatus; maxWorkspaces: number | null };
  lang: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [dialog, setDialog] = useState<"restore" | "purge" | "limit" | null>(null);
  const [pending, setPending] = useState(false);
  const [limit, setLimit] = useState<number>(user.maxWorkspaces ?? MAX_WORKSPACES_PER_USER);

  async function run(action: () => Promise<{ ok: boolean; message?: string }>) {
    setPending(true);
    const result = await action();
    setPending(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(result.message ?? "Done");
    setDialog(null);
    router.refresh();
  }

  if (user.status === "DELETED") return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={bn ? `${user.email}-এর অ্যাকশন` : `Actions for ${user.email}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {user.status === "DELETION_PENDING" ? (
            <>
              <DropdownMenuItem onSelect={() => setDialog("restore")}>
                <RotateCcw /> {bn ? "অ্যাকাউন্ট ফেরত আনুন" : "Restore account"}
              </DropdownMenuItem>
              <DropdownMenuItem destructive onSelect={() => setDialog("purge")}>
                <Trash2 /> {bn ? "এখনই স্থায়ীভাবে মুছুন" : "Delete for good now"}
              </DropdownMenuItem>
            </>
          ) : (
            <DropdownMenuItem onSelect={() => setDialog("limit")}>
              <Layers /> {bn ? "ওয়ার্কস্পেস সীমা" : "Workspace limit"}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={dialog === "restore"}
        onOpenChange={(o) => setDialog(o ? "restore" : null)}
        pending={pending}
        onConfirm={() => run(() => adminRestoreAccountAction({ userId: user.id }))}
        title={bn ? "অ্যাকাউন্ট ফেরত আনবেন?" : "Restore this account?"}
        description={
          bn
            ? `${user.email} আবার লগইন করতে পারবেন, ব্যবসার ডেটা ফিরে আসবে। আগের মডারেটররা ফেরত আসবেন না, আর Facebook / Instagram পেজ আবার কানেক্ট করতে হবে।`
            : `${user.email} can log in again and the business data comes back. Former moderators are not re-added, and Facebook / Instagram pages must be connected again.`
        }
        confirmLabel={bn ? "ফেরত আনুন" : "Restore"}
        cancelLabel={bn ? "বাতিল" : "Cancel"}
      />
      <ConfirmDialog
        open={dialog === "purge"}
        onOpenChange={(o) => setDialog(o ? "purge" : null)}
        destructive
        pending={pending}
        onConfirm={() => run(() => adminPurgeAccountAction({ userId: user.id }))}
        title={bn ? "স্থায়ীভাবে মুছে ফেলবেন?" : "Delete for good?"}
        description={
          bn
            ? `${user.email}-এর কাস্টমার, চ্যাট, অর্ডার, প্রোডাক্টসহ সব ডেটা এখনই মুছে যাবে। শুধু ক্রেডিট ও পেমেন্টের হিসাব থাকবে। এটা ফেরানো যাবে না।`
            : `All of ${user.email}'s customers, chats, orders, products and other data are deleted now. Only credit and payment records stay. This can't be undone.`
        }
        confirmLabel={bn ? "হ্যাঁ, মুছুন" : "Yes, delete"}
        cancelLabel={bn ? "বাতিল" : "Cancel"}
      />

      <Dialog open={dialog === "limit"} onOpenChange={(o) => !pending && setDialog(o ? "limit" : null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{bn ? "ওয়ার্কস্পেস সীমা" : "Workspace limit"}</DialogTitle>
            <DialogDescription>
              {bn
                ? `${user.email} কয়টি ব্যবসা/টিমে থাকতে পারবেন (নিজের ব্যবসা + টিম মিলিয়ে)। সাধারণ নিয়ম ${MAX_WORKSPACES_PER_USER}টি।`
                : `How many businesses/teams ${user.email} may be in (own + teams together). The default is ${MAX_WORKSPACES_PER_USER}.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor={`limit-${user.id}`}>{bn ? "সর্বোচ্চ" : "Maximum"}</Label>
            <NumberInput id={`limit-${user.id}`} value={limit} onChange={setLimit} />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => run(() => setWorkspaceLimitAction({ userId: user.id, maxWorkspaces: null }))}
            >
              {bn ? "সাধারণ নিয়মে ফেরত" : "Reset to default"}
            </Button>
            <Button
              type="button"
              disabled={pending || Number.isNaN(limit)}
              onClick={() => run(() => setWorkspaceLimitAction({ userId: user.id, maxWorkspaces: limit }))}
            >
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {bn ? "সেভ করুন" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
