"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Copy, CreditCard, Loader2, Plus, Send } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { localDigits } from "@/lib/i18n";
import { formatMoney, formatNumber } from "@/lib/utils";
import { handleActionResult } from "@/lib/form-feedback";
import { makeTopupRequestSchema, type TopupRequestInput } from "@/lib/validations/billing";
import { submitTopupRequestAction } from "@/server/actions/billing";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/lib/toast";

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
  onSubmitted,
}: {
  bkashNumber: string | null;
  bkashNote: string | null;
  packages: PublicCreditPackage[];
  lang?: Lang;
  onSubmitted?: () => void;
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
      onSubmitted?.();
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
      <CardContent className="space-y-4">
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

        <Form {...form}>
          <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4" noValidate>
            <FormField
              control={form.control}
              name="packageId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{bn ? "প্যাকেজ সিলেক্ট করুন" : "Select package"}</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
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

export function BuyCreditsModal({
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
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="gap-2">
          <Plus className="h-4 w-4" />
          {bn ? "ক্রেডিট কিনুন" : "Buy credits"}
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[90vh] max-w-lg flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="sr-only">
          <DialogTitle>{bn ? "ক্রেডিট কিনুন" : "Buy credits"}</DialogTitle>
          <DialogDescription>
            {bn ? "বিকাশ Send Money করে ক্রেডিট কিনুন" : "Purchase credits via bKash Send Money"}
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin flex-1 overflow-y-auto p-1">
          <BuyCreditsCard
            bkashNumber={bkashNumber}
            bkashNote={bkashNote}
            packages={packages}
            lang={lang}
            onSubmitted={() => setOpen(false)}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
