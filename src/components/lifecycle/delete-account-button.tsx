"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Lang } from "@/lib/i18n";
import { localDigits } from "@/lib/i18n";
import { ACCOUNT_PURGE_DAYS, ACCOUNT_SELF_RESTORE_DAYS } from "@/lib/account-lifecycle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { requestAccountDeletionAction } from "@/server/actions/lifecycle";

/**
 * Delete my account. The person types their email to confirm (our own modal, never window.confirm).
 * An owner with a team is told the team loses access and is pointed to ownership transfer first.
 */
export function DeleteAccountButton({
  lang,
  email,
  owner,
  variant = "button",
}: {
  lang: Lang;
  email: string;
  /** Set for the owner of a business: its name and how many moderators would lose access. */
  owner?: { workspaceName: string; teamCount: number; paidCredits: number; pendingTopups: number };
  variant?: "button" | "link";
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = (v: number) => localDigits(v, lang);
  const matches = typed.trim().toLowerCase() === email.trim().toLowerCase();

  async function confirm() {
    setPending(true);
    setError(null);
    const result = await requestAccountDeletionAction({ confirmEmail: typed });
    if (!result.ok) {
      setPending(false);
      setError(result.fieldErrors?.confirmEmail?.[0] ?? null);
      if (!result.fieldErrors?.confirmEmail) toast.error(result.message);
      return;
    }
    toast.success(result.message ?? (bn ? "অ্যাকাউন্ট ডিলিট করা হয়েছে" : "Account deleted"));
    router.push(result.data?.redirectTo ?? "/login");
    router.refresh();
  }

  return (
    <>
      {variant === "link" ? (
        <button type="button" className="text-xs text-muted-foreground underline-offset-4 hover:text-rose-300 hover:underline" onClick={() => setOpen(true)}>
          {bn ? "অ্যাকাউন্ট ডিলিট করুন" : "Delete my account"}
        </button>
      ) : (
        <Button variant="outline" className="w-full text-rose-300 hover:text-rose-200 sm:w-auto" onClick={() => setOpen(true)}>
          <Trash2 /> {bn ? "অ্যাকাউন্ট ডিলিট করুন" : "Delete my account"}
        </Button>
      )}

      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{bn ? "অ্যাকাউন্ট ডিলিট করবেন?" : "Delete your account?"}</DialogTitle>
            <DialogDescription>
              {bn
                ? `সাথে সাথে লগআউট হবেন${owner ? ", আর AI উত্তর দেওয়া ও Facebook/Instagram কানেকশন বন্ধ হবে" : ""}।`
                : `You'll be logged out at once${owner ? ", the AI stops replying and Facebook/Instagram are disconnected" : ""}.`}
            </DialogDescription>
          </DialogHeader>

          <ul className="space-y-1.5 text-sm text-muted-foreground">
            <li>
              {bn
                ? `• ${n(ACCOUNT_SELF_RESTORE_DAYS)} দিনের মধ্যে আবার লগইন করলে নিজেই ফিরিয়ে আনতে পারবেন।`
                : `• Log in within ${ACCOUNT_SELF_RESTORE_DAYS} days to restore it yourself.`}
            </li>
            <li>
              {bn
                ? `• এরপর ${n(ACCOUNT_PURGE_DAYS)} দিন পর্যন্ত সাপোর্টে যোগাযোগ করে ফেরত আনা যাবে।`
                : `• After that, support can restore it until day ${ACCOUNT_PURGE_DAYS}.`}
            </li>
            <li>
              {bn
                ? `• ${n(ACCOUNT_PURGE_DAYS)} দিন পর কাস্টমার, চ্যাট, অর্ডার, প্রোডাক্টসহ সব ডেটা স্থায়ীভাবে মুছে যাবে। শুধু ক্রেডিট ও পেমেন্টের হিসাব রাখা হবে।`
                : `• After ${ACCOUNT_PURGE_DAYS} days customers, chats, orders, products and all other data are deleted for good. Only credit and payment records are kept.`}
            </li>
            <li>
              {bn
                ? "• এই ইমেইল দিয়ে পরে আবার ব্যবসা খুললে ফ্রি ক্রেডিট পাবেন না।"
                : "• A new business on this email later won't get free credits again."}
            </li>
          </ul>

          {owner && (owner.paidCredits > 0 || owner.pendingTopups > 0) && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <p>
                {owner.paidCredits > 0 &&
                  (bn
                    ? `আপনার ${n(owner.paidCredits)}টি কেনা (পেইড) ক্রেডিট আছে। ডিলিট করলে এগুলো ব্যবহার করা যাবে না, টাকাও ফেরত হয় না। ফিরিয়ে আনলে আবার পাবেন। `
                    : `You have ${owner.paidCredits} paid credits. They can't be used after deletion and aren't refunded; restoring the account brings them back. `)}
                {owner.pendingTopups > 0 &&
                  (bn
                    ? `${n(owner.pendingTopups)}টি টপ-আপ রিকোয়েস্ট এখনো রিভিউ হয়নি।`
                    : `${owner.pendingTopups} top-up request(s) are still waiting for review.`)}
              </p>
            </div>
          )}

          {owner && owner.teamCount > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <p>
                {bn
                  ? `${owner.workspaceName}-এর টিমে ${n(owner.teamCount)} জন মডারেটর আছেন। তারা সাথে সাথে বাদ পড়বেন। ব্যবসাটা চালু রাখতে চাইলে আগে `
                  : `${owner.workspaceName} has ${owner.teamCount} moderator(s). They lose access at once. To keep the business running, first `}
                <Link href="/dashboard/team" className="font-medium text-primary underline-offset-4 hover:underline">
                  {bn ? "কাউকে মালিকানা দিন" : "transfer ownership"}
                </Link>
                {bn ? "।" : "."}
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="confirmEmail">
              {bn ? "নিশ্চিত করতে আপনার ইমেইল লিখুন" : "Type your email to confirm"}
            </Label>
            <Input
              id="confirmEmail"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={email}
              autoComplete="off"
              aria-invalid={Boolean(error)}
            />
            {error && <p className="text-[13px] text-destructive">{error}</p>}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>
              {bn ? "ফিরে যান" : "Cancel"}
            </Button>
            <Button type="button" variant="destructive" disabled={pending || !matches} onClick={confirm}>
              {pending && <Loader2 className="animate-spin" />}
              {bn ? "হ্যাঁ, ডিলিট করুন" : "Yes, delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
