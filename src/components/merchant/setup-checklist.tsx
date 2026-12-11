"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle, ListChecks, Plug, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { localDigits, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface SetupChecklistProps {
  hasProducts?: boolean;
  hasBusinessInfo: boolean;
  hasChannel: boolean;
  publicKey: string;
  workspaceName: string;
  lang?: Lang;
}

export function SetupChecklist({
  hasBusinessInfo,
  hasChannel,
  lang = "en",
}: SetupChecklistProps) {
  const bn = lang === "bn";
  const steps = [
    {
      done: hasChannel,
      title: bn ? "১. চ্যানেল কানেক্ট করুন" : "1. Connect a Channel",
      description: bn
        ? "Facebook Page বা Instagram অ্যাকাউন্ট মাত্র ১ ক্লিকে কানেক্ট করুন।"
        : "Connect your Facebook Page or Instagram account in 1 click.",
      href: "/dashboard/channels",
      cta: bn ? "চ্যানেল কানেক্ট" : "Connect channel",
      icon: Plug,
    },
    {
      done: hasBusinessInfo,
      title: bn ? "২. ব্যবসার তথ্য ও নিয়ম সেট করুন" : "2. Configure Business Info",
      description: bn
        ? "ব্যবসার ধরন (পণ্য/সার্ভিস), পেমেন্ট নিয়ম ও ডেলিভারি/সার্ভিস তথ্য সেট করুন।"
        : "Set your business type (product/service), payment policy, and delivery or service details.",
      href: "/dashboard/settings",
      cta: bn ? "তথ্য সেট করুন" : "Configure business",
      icon: Settings2,
    },
  ];

  const completed = steps.filter((s) => s.done).length;
  const [open, setOpen] = useState(completed < steps.length);

  // Never show once all steps are completed.
  if (completed === steps.length) return null;

  return (
    <>
      {!open && (
        <Button
          type="button"
          variant="outline"
          onClick={() => setOpen(true)}
          className="border-amber-400/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 hover:text-white"
        >
          <ListChecks className="h-4 w-4" />
          {bn ? `সেটআপ বাকি (${localDigits(completed, lang)}/২)` : `Complete setup (${completed}/2)`}
        </Button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl border-amber-400/30 bg-[#0b0d14]">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <Badge variant="warning">
                {bn ? `২ ধাপে সেটআপ · ${localDigits(completed, lang)}/২ সম্পন্ন` : `Quick Setup · ${completed}/2 done`}
              </Badge>
            </div>
            <DialogTitle className="pt-1 text-xl leading-snug text-white">
              {bn ? "মাত্র ৫ মিনিটে আপনার AI সেলস অ্যাসিস্ট্যান্ট চালু করুন" : "Launch your AI sales assistant in 5 minutes"}
            </DialogTitle>
            <DialogDescription>
              {bn
                ? "নিচের ২টি কাজ শেষ করলেই বট অটোমেটিক কাস্টমারদের উত্তর দেওয়া ও অর্ডার/বুকিং নেওয়া শুরু করবে।"
                : "Complete these 2 steps so your AI can answer customers accurately and take orders or bookings automatically."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 py-2 md:grid-cols-2">
            {steps.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.title}
                  className={cn(
                    "flex flex-col justify-between rounded-xl border p-4 transition-colors",
                    step.done
                      ? "border-emerald-500/35 bg-emerald-500/10"
                      : "border-amber-300/25 bg-white/[0.03] hover:border-amber-300/50",
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.08] text-amber-200">
                        <Icon className="h-4 w-4" />
                      </span>
                      {step.done ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                      ) : (
                        <Circle className="h-5 w-5 text-amber-300/60" />
                      )}
                    </div>
                    <p className="mt-3 font-semibold leading-snug text-white">{step.title}</p>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{step.description}</p>
                  </div>
                  <div className="mt-4">
                    <Button asChild size="sm" variant={step.done ? "ghost" : "default"} className="w-full justify-between">
                      <Link href={step.href} onClick={() => setOpen(false)}>
                        {step.done ? (bn ? "সম্পন্ন ✓" : "Done ✓") : step.cta}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {bn ? "পরে করব" : "Later"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
