"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, CreditCard, Loader2, Plus, RotateCcw, ShieldCheck } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { localDigits } from "@/lib/i18n";
import { cn, formatMoney, formatNumber } from "@/lib/utils";
import { handleActionResult } from "@/lib/form-feedback";
import { CHECKOUT_METHODS, makeCreditCheckoutSchema, type CreditCheckoutInput } from "@/lib/validations/billing";
import { startCreditCheckoutAction } from "@/server/actions/billing";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface PublicCreditPackage {
  id: string;
  name: string;
  amountBdt: number;
  credits: number;
}

const METHOD_NAME = {
  bkash: { bn: "বিকাশ", en: "bKash" },
  nagad: { bn: "নগদ", en: "Nagad" },
  rocket: { bn: "রকেট", en: "Rocket" },
} as const;

interface BuyCreditsProps {
  /** False until RFC Pay is configured on the server. */
  enabled: boolean;
  packages: PublicCreditPackage[];
  lang?: Lang;
  /** "Try again": pay this unpaid order instead of making a new one. `packages` then holds only its package. */
  orderId?: string;
}

export function BuyCreditsCard({ enabled, packages, lang = "en", orderId }: BuyCreditsProps) {
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);
  const [error, setError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);

  const form = useForm<CreditCheckoutInput>({
    resolver: zodResolver(makeCreditCheckoutSchema(lang)),
    mode: "onChange",
    defaultValues: { packageId: packages[0]?.id ?? "", method: "bkash", senderNumber: "", orderId, theme: "dark" },
  });
  const loading = form.formState.isSubmitting || redirecting;
  const selectedPkg = packages.find((p) => p.id === form.watch("packageId")) ?? null;

  // Back button from the payment page: the browser may restore this page as it was, still "loading".
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setRedirecting(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const theme = document.documentElement.classList.contains("light") ? "light" : "dark";
    try {
      const res = await startCreditCheckoutAction({ ...values, theme });
      if (res.ok && res.data) {
        setRedirecting(true);
        window.location.assign(res.data.checkoutUrl);
        return;
      }
      handleActionResult(res, form);
      if (!res.ok) setError(res.message);
    } catch {
      // Network failure or the server gave up waiting for the gateway.
      setError(
        bn
          ? "পেমেন্ট সার্ভারে সংযোগ করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।"
          : "Couldn't reach the payment server. Please try again in a moment.",
      );
    }
  });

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
            ? "প্যাকেজ ও পেমেন্টের মাধ্যম বেছে নিন। পেমেন্ট কনফার্ম হলেই ক্রেডিট নিজে থেকে যোগ হবে।"
            : "Choose a package and payment method. Credits are added automatically once the payment is confirmed."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="packageId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{bn ? "প্যাকেজ" : "Package"}</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange} disabled={loading || Boolean(orderId)}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={bn ? "প্যাকেজ বেছে নিন" : "Choose a package"} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {packages.map((pkg) => (
                        <SelectItem key={pkg.id} value={pkg.id}>
                          {pkg.name} — {money(pkg.amountBdt)} ({n(pkg.credits)} {bn ? "ক্রেডিট" : "credits"})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="method"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{bn ? "পেমেন্টের মাধ্যম" : "Payment method"}</FormLabel>
                  <FormControl>
                    <div role="group" aria-label={bn ? "পেমেন্টের মাধ্যম" : "Payment method"} className="grid grid-cols-3 gap-2">
                      {CHECKOUT_METHODS.map((m) => (
                        <button
                          key={m}
                          type="button"
                          aria-pressed={field.value === m}
                          disabled={loading}
                          onClick={() => field.onChange(m)}
                          className={cn(
                            "h-10 rounded-xl border text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
                            field.value === m
                              ? "border-pink-500/25 bg-pink-500/10 text-white"
                              : "border-white/[0.08] bg-white/[0.02] text-slate-300 hover:bg-white/[0.05]",
                          )}
                        >
                          {METHOD_NAME[m][bn ? "bn" : "en"]}
                        </button>
                      ))}
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="senderNumber"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{bn ? "যে নম্বর থেকে টাকা পাঠাবেন" : "Number you will pay from"}</FormLabel>
                  <FormControl>
                    <Input type="tel" inputMode="tel" autoComplete="tel" placeholder="017XXXXXXXX" disabled={loading} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {error && !loading && (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{error}</p>
              </div>
            )}

            <Button type="submit" className="w-full" disabled={loading || !selectedPkg}>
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
          </form>
        </Form>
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
      <DialogContent className="flex max-h-[90vh] max-w-lg flex-col gap-0 overflow-hidden p-0">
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
