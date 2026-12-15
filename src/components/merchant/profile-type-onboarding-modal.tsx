"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Briefcase, Loader2, Package, Sparkles, Store } from "lucide-react";
import { toast } from "@/lib/toast";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { completeOnboardingAction } from "@/server/actions/creator-resources";

type Choice = "PRODUCT_STORE" | "SERVICE_BUSINESS" | "BOTH" | "CONTENT_CREATOR";

export function ProfileTypeOnboardingModal({ lang }: { lang: Lang }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [group, setGroup] = useState<"BUSINESS" | "CREATOR">("BUSINESS");
  const [bizSubtype, setBizSubtype] = useState<"PRODUCT_STORE" | "SERVICE_BUSINESS" | "BOTH">("PRODUCT_STORE");
  const [pending, startTransition] = useTransition();

  const selectedType: Choice = group === "CREATOR" ? "CONTENT_CREATOR" : bizSubtype;

  function handleSave() {
    startTransition(async () => {
      const res = await completeOnboardingAction({ businessType: selectedType });
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent
        className="max-w-lg border-white/10 bg-[#0d111d] sm:max-w-xl [&>button]:hidden"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="text-xl">
            {bn ? "আপনার প্রোফাইলের ধরন বেছে নিন" : "Choose your profile type"}
          </DialogTitle>
          <DialogDescription>
            {bn
              ? "আপনি কি ব্যবসা পরিচালনা করবেন নাকি কনটেন্ট ক্রিয়েটর হিসেবে কাজ করবেন? পরে সেটিংস থেকে পরিবর্তন করতে পারবেন।"
              : "Are you running a business or working as a content creator? You can switch anytime from Settings."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setGroup("BUSINESS")}
            className={cn(
              "flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-all",
              group === "BUSINESS"
                ? "border-indigo-500 bg-indigo-500/15 shadow-[0_0_24px_-8px_rgba(99,102,241,0.5)]"
                : "border-white/10 bg-white/[0.02] hover:border-white/20",
            )}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold text-white">{bn ? "ব্যবসা (Business)" : "Business"}</p>
              <p className="mt-0.5 text-xs text-slate-400">
                {bn
                  ? "পণ্য বিক্রি, সার্ভিস বুকিং, অর্ডার ও কাস্টমার সাপোর্ট।"
                  : "Sell products, take service bookings, manage orders & support."}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setGroup("CREATOR")}
            className={cn(
              "flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-all",
              group === "CREATOR"
                ? "border-pink-500 bg-pink-500/15 shadow-[0_0_24px_-8px_rgba(236,72,153,0.5)]"
                : "border-white/10 bg-white/[0.02] hover:border-white/20",
            )}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-pink-500/20 text-pink-300">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold text-white">{bn ? "কনটেন্ট ক্রিয়েটর" : "Content Creator"}</p>
              <p className="mt-0.5 text-xs text-slate-400">
                {bn
                  ? "পোস্টের কমেন্ট অনুযায়ী ইনবক্সে অটো রিসোর্স, লিংক, ছবি বা PDF পাঠানো।"
                  : "Auto-send resources, links, images or PDFs to commenters per post."}
              </p>
            </div>
          </button>
        </div>

        {group === "BUSINESS" && (
          <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <p className="text-xs font-medium text-slate-300">
              {bn ? "আপনার ব্যবসার ধরন নির্বাচন করুন:" : "Select your business model:"}
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { id: "PRODUCT_STORE" as const, icon: Package, label: bn ? "পণ্য বিক্রি" : "Products" },
                { id: "SERVICE_BUSINESS" as const, icon: Briefcase, label: bn ? "সার্ভিস ব্যবসা" : "Services" },
                { id: "BOTH" as const, icon: Store, label: bn ? "পণ্য ও সার্ভিস" : "Both" },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = bizSubtype === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBizSubtype(opt.id)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors",
                      active
                        ? "border-indigo-400 bg-indigo-500/20 text-white"
                        : "border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/[0.05]",
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" onClick={handleSave} disabled={pending} className="w-full sm:w-auto">
            {pending && <Loader2 className="animate-spin" />}
            {bn ? "এগিয়ে যান" : "Continue"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
