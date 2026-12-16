"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Gift, Hourglass, Loader2, LogOut, Store, Users } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Lang } from "@/lib/i18n";
import { localDigits } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DeleteAccountButton } from "@/components/lifecycle/delete-account-button";
import { createOwnBusinessAction, joinMyPendingInviteAction } from "@/server/actions/lifecycle";
import { logoutAction } from "@/server/actions/auth";

export function WelcomePanel({
  lang,
  email,
  freeCredits,
  invite,
  isSuperAdmin,
}: {
  lang: Lang;
  email: string;
  /** Welcome credits a new business would get (0 when this email already had them). */
  freeCredits: number;
  invite: { workspaceName: string; inviterName: string } | null;
  isSuperAdmin: boolean;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"create" | "join" | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setPending("create");
    setError(null);
    const result = await createOwnBusinessAction({ businessName: name });
    if (!result.ok) {
      setPending(null);
      setError(result.fieldErrors?.businessName?.[0] ?? null);
      if (!result.fieldErrors?.businessName) toast.error(result.message);
      return;
    }
    toast.success(result.message ?? (bn ? "ব্যবসা খোলা হয়েছে!" : "Your business is ready!"));
    router.push(result.data?.redirectTo ?? "/dashboard");
    router.refresh();
  }

  async function join() {
    setPending("join");
    const result = await joinMyPendingInviteAction();
    if (!result.ok) {
      setPending(null);
      toast.error(result.message);
      return;
    }
    toast.success(result.message ?? (bn ? "টিমে যোগ দিয়েছেন!" : "You joined the team!"));
    router.push(result.data?.redirectTo ?? "/dashboard");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {invite && (
        <div className="rounded-2xl border border-primary/30 bg-primary/10 p-4">
          <div className="flex items-start gap-3">
            <Users className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-foreground">
                {bn ? `${invite.workspaceName} আপনাকে ইনভাইট করেছে` : `${invite.workspaceName} invited you`}
              </p>
              <p className="mt-0.5 text-muted-foreground">
                {bn ? `${invite.inviterName} আপনাকে মডারেটর হিসেবে যোগ দিতে বলেছেন।` : `${invite.inviterName} asked you to join as a moderator.`}
              </p>
            </div>
          </div>
          <Button className="mt-3 w-full" onClick={join} disabled={pending !== null}>
            {pending === "join" && <Loader2 className="animate-spin" />}
            {bn ? "টিমে যোগ দিন" : "Join the team"}
          </Button>
        </div>
      )}

      <form onSubmit={create} className="rounded-2xl border bg-muted/40 p-4">
        <div className="flex items-start gap-3">
          <Store className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div className="min-w-0 text-sm">
            <p className="font-semibold text-foreground">{bn ? "নিজের ব্যবসা খুলুন" : "Open your own business"}</p>
            <p className="mt-0.5 break-all text-muted-foreground">
              {bn ? `${email} এই অ্যাকাউন্টেই ব্যবসার মালিক হবেন।` : `${email} becomes the owner of the new business.`}
            </p>
          </div>
        </div>
        <div className="mt-4 space-y-1.5">
          <Label htmlFor="businessName">{bn ? "ব্যবসার নাম" : "Business name"}</Label>
          <Input
            id="businessName"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={bn ? "যেমন: রহিম গ্যাজেট" : "e.g. Rahim Gadget"}
            maxLength={80}
            aria-invalid={Boolean(error)}
          />
          {error && <p className="text-[13px] text-destructive">{error}</p>}
        </div>
        <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
          <Gift className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {freeCredits > 0
            ? bn
              ? `নতুন ব্যবসায় ${localDigits(freeCredits, lang)} ফ্রি ক্রেডিট পাবেন।`
              : `The new business gets ${freeCredits} free credits.`
            : bn
              ? "এই ইমেইল আগে একবার ফ্রি ক্রেডিট নিয়েছে, তাই নতুন ব্যবসায় ফ্রি ক্রেডিট থাকবে না। টপ-আপ করে শুরু করতে পারবেন।"
              : "This email already had its free credits once, so the new business starts without them. You can top up to begin."}
        </p>
        <Button type="submit" className="mt-4 h-11 w-full" disabled={pending !== null}>
          {pending === "create" && <Loader2 className="animate-spin" />}
          {bn ? "ব্যবসা খুলুন" : "Open business"}
        </Button>
      </form>

      <div className="rounded-2xl border p-4">
        <div className="flex items-start gap-3 text-sm">
          <Hourglass className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
          <div className="min-w-0">
            <p className="font-semibold text-foreground">{bn ? "নতুন ইনভাইটের অপেক্ষা করবেন?" : "Waiting for an invite?"}</p>
            <p className="mt-0.5 text-muted-foreground">
              {bn
                ? "কোনো ব্যবসার মালিক ইনভাইট পাঠালে লিংকটি খুলে এই ইমেইল দিয়ে যোগ দিন।"
                : "When a business owner invites you, open the link and join with this email."}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          {isSuperAdmin && (
            <Button variant="outline" className="w-full sm:flex-1" onClick={() => router.push("/admin")}>
              {bn ? "অ্যাডমিন প্যানেল" : "Admin panel"}
            </Button>
          )}
          <form action={logoutAction} className="w-full sm:flex-1">
            <Button type="submit" variant="outline" className="w-full">
              <LogOut /> {bn ? "লগআউট" : "Log out"}
            </Button>
          </form>
        </div>
      </div>

      <div className="text-center">
        <DeleteAccountButton lang={lang} email={email} variant="link" />
      </div>
    </div>
  );
}
