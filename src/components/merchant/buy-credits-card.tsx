"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Coins, Copy, CreditCard, Loader2, Send } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { localDigits } from "@/lib/i18n";
import { cn, formatMoney, formatNumber } from "@/lib/utils";
import { handleActionResult } from "@/lib/form-feedback";
import { makeTopupRequestSchema, type TopupRequestInput } from "@/lib/validations/billing";
import { submitTopupRequestAction } from "@/server/actions/billing";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

export interface PublicCreditPackage {
  id: string;
  name: string;
  amountBdt: number;
  credits: number;
}

export function BuyCreditsCard({
  bkashNumber,
  bkashNote,
  packages,
  lang = "en",
}: {
  bkashNumber: string | null;
  bkashNote: string | null;
  packages: PublicCreditPackage[];
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);
  const router = useRouter();
  const [copied, setCopied] = useState(false);

  const form = useForm<TopupRequestInput>({
    resolver: zodResolver(makeTopupRequestSchema(lang)),
    mode: "onChange",
    defaultValues: {
      packageId: packages[0]?.id ?? "",
      senderNumber: "",
      transactionId: "",
    },
  });

  const selectedId = form.watch("packageId");
  const selectedPkg = packages.find((p) => p.id === selectedId) ?? packages[0] ?? null;

  async function copyNumber() {
    if (!bkashNumber) return;
    try {
      await navigator.clipboard.writeText(bkashNumber);
      setCopied(true);
      toast.success(bn ? "বিকাশ নম্বর কপি হয়েছে" : "bKash number copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await submitTopupRequestAction(values);
    if (handleActionResult(res, form)) {
      form.reset({
        packageId: selectedPkg?.id ?? "",
        senderNumber: "",
        transactionId: "",
      });
      router.refresh();
    }
  });

  if (!bkashNumber || packages.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-pink-400" />
            {bn ? "ক্রেডিট কিনুন (bKash Send Money)" : "Buy credits (bKash Send Money)"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-muted-foreground">
            {bn
              ? "বিকাশ পেমেন্ট ও প্যাকেজ এখনো সেট করা হয়নি। ক্রেডিট নিতে প্ল্যাটফর্ম অ্যাডমিনের সাথে যোগাযোগ করুন।"
              : "bKash payment and packages are not configured yet. Please contact the platform admin."}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden border-pink-500/20 bg-gradient-to-br from-pink-500/[0.04] via-card to-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-pink-400" />
          {bn ? "ক্রেডিট কিনুন (bKash Send Money)" : "Buy credits (bKash Send Money)"}
        </CardTitle>
        <CardDescription>
          {bn
            ? "প্যাকেজ সিলেক্ট করে নিচের বিকাশ নম্বরে Send Money করুন, তারপর Transaction ID (TrxID) সাবমিট করুন।"
            : "Select a package, Send Money to the bKash number below, and submit your Transaction ID (TrxID)."}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-4">
          <div className="rounded-xl border border-pink-500/25 bg-pink-500/10 p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-pink-300">
              {bn ? "বিকাশ Send Money নম্বর" : "bKash Send Money number"}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono text-xl font-bold tracking-wide text-white">{bkashNumber}</p>
                {bkashNote && <p className="text-xs text-pink-200/80">{bkashNote}</p>}
              </div>
              <Button type="button" size="sm" variant="outline" className="border-pink-400/30 bg-white/5 hover:bg-white/10" onClick={copyNumber}>
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? (bn ? "কপি হয়েছে" : "Copied") : bn ? "নম্বর কপি করুন" : "Copy number"}
              </Button>
            </div>
          </div>

          <div>
            <p className="mb-2.5 text-xs font-medium text-slate-300">
              {bn ? "১. প্যাকেজ সিলেক্ট করুন" : "1. Choose a credit package"}
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {packages.map((pkg) => {
                const active = pkg.id === selectedPkg?.id;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => form.setValue("packageId", pkg.id, { shouldValidate: true })}
                    className={cn(
                      "flex flex-col items-start rounded-xl border p-3.5 text-left transition-all",
                      active
                        ? "border-pink-400 bg-pink-500/15 shadow-sm ring-1 ring-pink-400/50"
                        : "border-white/[0.08] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]",
                    )}
                  >
                    <span className="text-xs font-medium text-slate-300">{pkg.name}</span>
                    <span className="mt-1 text-lg font-bold text-white tabular-nums">{money(pkg.amountBdt)}</span>
                    <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-400 tabular-nums">
                      <Coins className="h-3 w-3" /> {n(pkg.credits)} {bn ? "ক্রেডিট" : "credits"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <Form {...form}>
          <form onSubmit={onSubmit} className="flex flex-col justify-between gap-4 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4" noValidate>
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/[0.06] pb-3 text-sm">
                <span className="text-slate-400">{bn ? "নির্বাচিত প্যাকেজ" : "Selected package"}</span>
                {selectedPkg ? (
                  <span className="font-semibold text-white tabular-nums">
                    {selectedPkg.name} · {money(selectedPkg.amountBdt)} ({n(selectedPkg.credits)} {bn ? "ক্রেডিট" : "credits"})
                  </span>
                ) : (
                  <span>—</span>
                )}
              </div>

              <FormField
                control={form.control}
                name="transactionId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{bn ? "Transaction ID (TrxID)" : "Transaction ID (TrxID)"}</FormLabel>
                    <FormControl>
                      <Input placeholder={bn ? "যেমন: 9KJ7HD2LQ1" : "e.g. 9KJ7HD2LQ1"} className="font-mono uppercase" {...field} />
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
                    <FormLabel>{bn ? "যে বিকাশ নম্বর থেকে পাঠিয়েছেন (ঐচ্ছিক)" : "Sender bKash number (optional)"}</FormLabel>
                    <FormControl>
                      <Input placeholder="017XXXXXXXX" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <Button type="submit" className="w-full" disabled={form.formState.isSubmitting || !selectedPkg}>
              {form.formState.isSubmitting ? <Loader2 className="animate-spin" /> : <Send />}
              {bn ? "পেমেন্ট সাবমিট করুন" : "Submit payment"}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
