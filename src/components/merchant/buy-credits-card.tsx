"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, CreditCard, Loader2, Plus, RotateCcw, ShieldCheck } from "lucide-react";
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

/** Package cards and a Pay button. Pay opens the RFC Pay checkout, where the customer picks bKash / Nagad / Rocket and their number. */
export function BuyCreditsCard({ enabled, packages, lang = "en", orderId }: BuyCreditsProps) {
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);
  const [selectedId, setSelectedId] = useState(packages[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const selectedPkg = packages.find((p) => p.id === selectedId) ?? null;

  // Back button from the payment page: the browser may restore this page as it was, still "loading".
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setLoading(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const pay = async () => {
    if (loading || !selectedPkg) return;
    setError(null);
    setLoading(true);
    const theme = document.documentElement.classList.contains("light") ? "light" : "dark";
    try {
      const res = await startCreditCheckoutAction({ packageId: selectedPkg.id, orderId, theme });
      if (res.ok && res.data) {
        window.location.assign(res.data.checkoutUrl);
        return; // keep the spinner until the browser leaves
      }
      setError(res.ok ? null : res.message);
    } catch {
      // Network failure or the server gave up waiting for the gateway.
      setError(
        bn
          ? "পেমেন্ট সার্ভারে সংযোগ করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।"
          : "Couldn't reach the payment server. Please try again in a moment.",
      );
    }
    setLoading(false);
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
            ? "প্যাকেজ বেছে নিয়ে পেমেন্ট করুন। পরের পেজে বিকাশ, নগদ বা রকেটে পেমেন্ট করবেন, কনফার্ম হলেই ক্রেডিট নিজে থেকে যোগ হবে।"
            : "Pick a package and tap Pay. You'll pay with bKash, Nagad or Rocket on the next page, and credits are added as soon as the payment is confirmed."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          role="radiogroup"
          aria-label={bn ? "প্যাকেজ" : "Package"}
          className="flex flex-wrap justify-center gap-2"
        >
          {packages.map((pkg) => {
            const selected = pkg.id === selectedId;
            return (
              <button
                key={pkg.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  setSelectedId(pkg.id);
                  setError(null);
                }}
                disabled={loading}
                className={cn(
                  // Flex, not grid, so a part-filled last row sits in the middle.
                  packages.length === 1
                    ? "w-full"
                    : packages.length === 2
                      ? "w-[calc(50%-0.25rem)]"
                      : "w-[calc(50%-0.25rem)] sm:w-[calc((100%-1rem)/3)]",
                  "relative flex flex-col gap-1.5 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60",
                  selected
                    ? "border-pink-500/50 bg-pink-500/10 ring-1 ring-pink-500/30"
                    : "border-white/[0.08] bg-white/[0.02] hover:border-pink-500/30 hover:bg-pink-500/[0.05]",
                )}
              >
                {selected && <CheckCircle2 className="absolute right-2.5 top-2.5 h-4 w-4 text-pink-400" />}
                <span className="truncate pr-5 text-xs font-medium text-slate-400">{pkg.name}</span>
                <span className="flex items-baseline gap-1">
                  <span className="text-lg font-semibold leading-none text-white">{n(pkg.credits)}</span>
                  <span className="text-[11px] text-muted-foreground">{bn ? "ক্রেডিট" : "credits"}</span>
                </span>
                <span className="mt-auto border-t border-white/[0.06] pt-1.5 text-sm font-semibold text-pink-300">
                  {money(pkg.amountBdt)}
                </span>
              </button>
            );
          })}
        </div>

        {error && !loading && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        <Button type="button" className="w-full" onClick={pay} disabled={loading || !selectedPkg}>
          {loading ? <Loader2 className="animate-spin" /> : error ? <RotateCcw /> : <ShieldCheck />}
          {loading
            ? bn
              ? "পেমেন্ট পেজ খোলা হচ্ছে…"
              : "Opening the payment page…"
            : error
              ? bn
                ? "আবার চেষ্টা করুন"
                : "Try again"
              : selectedPkg
                ? bn
                  ? `${money(selectedPkg.amountBdt)} পেমেন্ট করুন`
                  : `Pay ${money(selectedPkg.amountBdt)}`
                : bn
                  ? "পেমেন্ট করুন"
                  : "Pay"}
        </Button>
        {loading && (
          <p className="text-center text-xs text-muted-foreground" aria-live="polite">
            {bn ? "এতে এক মিনিট পর্যন্ত লাগতে পারে। পেজটি বন্ধ করবেন না।" : "This can take up to a minute. Please keep this page open."}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export function BuyCreditsModal({
  triggerLabel,
  small,
  ...props
}: BuyCreditsProps & { triggerLabel?: string; /** Icon-only trigger for table rows (the label becomes its tooltip). */ small?: boolean }) {
  const bn = props.lang === "bn";
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          className={small ? "h-8 w-8 p-0" : "gap-2"}
          size={small ? "sm" : undefined}
          // A row's compact trigger is just the icon; its name shows on hover and to screen readers.
          title={small ? triggerLabel : undefined}
          aria-label={small ? triggerLabel : undefined}
        >
          {triggerLabel ? (
            <RotateCcw className={small ? "h-3.5 w-3.5" : "h-4 w-4"} />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          {!small && (triggerLabel ?? (bn ? "ক্রেডিট কিনুন" : "Buy credits"))}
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
