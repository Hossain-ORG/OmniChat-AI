"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ChevronRight, CreditCard, Loader2, Plus, RotateCcw } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { localDigits } from "@/lib/i18n";
import { cn, formatMoney, formatNumber } from "@/lib/utils";
import { startCreditCheckoutAction } from "@/server/actions/billing";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export interface PublicCreditPackage {
  id: string;
  name: string;
  amountBdt: number;
  credits: number;
}

interface BuyCreditsProps {
  /** False until RFC Pay is configured on the server. */
  enabled: boolean;
  packages: PublicCreditPackage[];
  lang?: Lang;
  /** "Try again": pay this unpaid order instead of making a new one. `packages` then holds only its package. */
  orderId?: string;
}

/** Package cards. A tap opens the RFC Pay checkout, where the customer picks bKash / Nagad / Rocket and their number. */
export function BuyCreditsCard({ enabled, packages, lang = "en", orderId }: BuyCreditsProps) {
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);
  const [error, setError] = useState<{ packageId: string; message: string } | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  // Back button from the payment page: the browser may restore this page as it was, still "loading".
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setPendingId(null);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const pay = async (packageId: string) => {
    if (pendingId) return;
    setError(null);
    setPendingId(packageId);
    const theme = document.documentElement.classList.contains("light") ? "light" : "dark";
    try {
      const res = await startCreditCheckoutAction({ packageId, orderId, theme });
      if (res.ok && res.data) {
        window.location.assign(res.data.checkoutUrl);
        return; // keep the spinner until the browser leaves
      }
      setError({ packageId, message: res.ok ? "" : res.message });
    } catch {
      // Network failure or the server gave up waiting for the gateway.
      setError({
        packageId,
        message: bn
          ? "পেমেন্ট সার্ভারে সংযোগ করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।"
          : "Couldn't reach the payment server. Please try again in a moment.",
      });
    }
    setPendingId(null);
  };

  const title = (
    <CardTitle className="flex items-center gap-2">
      <CreditCard className="h-4 w-4 text-pink-400" />
      {bn ? "ক্রেডিট কিনুন" : "Buy credits"}
    </CardTitle>
  );

  if (!enabled || packages.length === 0) {
    return (
      <Card>
        <CardHeader>{title}</CardHeader>
        <CardContent>
          <p className="rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-muted-foreground">
            {bn
              ? "অনলাইন পেমেন্ট বা প্যাকেজ এখনো সেট করা হয়নি। ক্রেডিট নিতে প্ল্যাটফর্ম অ্যাডমিনের সাথে যোগাযোগ করুন।"
              : "Online payment or packages are not configured yet. Please contact the platform admin."}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden border-pink-500/20 bg-gradient-to-br from-pink-500/[0.04] via-card to-card">
      <CardHeader>
        {title}
        <CardDescription>
          {bn
            ? "একটি প্যাকেজ বেছে নিন। পরের পেজে বিকাশ, নগদ বা রকেটে পেমেন্ট করবেন, কনফার্ম হলেই ক্রেডিট নিজে থেকে যোগ হবে।"
            : "Pick a package. You'll pay with bKash, Nagad or Rocket on the next page, and credits are added as soon as the payment is confirmed."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className={cn("grid grid-cols-2 gap-2", packages.length > 2 ? "sm:grid-cols-3" : packages.length === 1 && "grid-cols-1")}>
          {packages.map((pkg) => {
            const loading = pendingId === pkg.id;
            const failed = error?.packageId === pkg.id && !loading;
            return (
              <button
                key={pkg.id}
                type="button"
                onClick={() => pay(pkg.id)}
                disabled={Boolean(pendingId)}
                aria-busy={loading}
                className={cn(
                  "group flex flex-col gap-1.5 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
                  loading
                    ? "border-pink-500/40 bg-pink-500/10"
                    : "border-white/[0.08] bg-white/[0.02] hover:border-pink-500/30 hover:bg-pink-500/[0.06]",
                  pendingId && !loading && "opacity-50",
                )}
              >
                <span className="truncate text-xs font-medium text-slate-400">{pkg.name}</span>
                <span className="flex items-baseline gap-1">
                  <span className="text-lg font-semibold leading-none text-white">{n(pkg.credits)}</span>
                  <span className="text-[11px] text-muted-foreground">{bn ? "ক্রেডিট" : "credits"}</span>
                </span>
                <span className="mt-auto flex items-center justify-between gap-1 border-t border-white/[0.06] pt-1.5">
                  <span className="text-sm font-semibold text-pink-300">{money(pkg.amountBdt)}</span>
                  <span className="flex items-center gap-0.5 text-[11px] font-medium text-slate-300 group-hover:text-white">
                    {loading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : failed ? (
                      <>
                        <RotateCcw className="h-3 w-3" />
                        {bn ? "আবার চেষ্টা" : "Try again"}
                      </>
                    ) : (
                      <>
                        {bn ? "কিনুন" : "Buy"}
                        <ChevronRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {error?.message && !pendingId && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{error.message}</p>
          </div>
        )}
        {pendingId && (
          <p className="text-center text-xs text-muted-foreground" aria-live="polite">
            {bn
              ? "পেমেন্ট পেজ খোলা হচ্ছে… এক মিনিট পর্যন্ত লাগতে পারে, পেজটি বন্ধ করবেন না।"
              : "Opening the payment page… this can take up to a minute. Please keep this page open."}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export function BuyCreditsModal({ triggerLabel, ...props }: BuyCreditsProps & { triggerLabel?: string }) {
  const bn = props.lang === "bn";
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="gap-2">
          {triggerLabel ? <RotateCcw className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {triggerLabel ?? (bn ? "ক্রেডিট কিনুন" : "Buy credits")}
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="sr-only">
          <DialogTitle>{bn ? "ক্রেডিট কিনুন" : "Buy credits"}</DialogTitle>
          <DialogDescription>
            {bn ? "বিকাশ, নগদ বা রকেটে পেমেন্ট করে ক্রেডিট কিনুন" : "Buy credits with bKash, Nagad or Rocket"}
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin flex-1 overflow-y-auto p-1">
          <BuyCreditsCard {...props} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
