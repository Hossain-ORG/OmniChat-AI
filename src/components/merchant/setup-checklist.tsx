import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle, Package, Plug, Settings2, Sparkles } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SandboxChat } from "./sandbox-chat";
import { cn } from "@/lib/utils";

export interface SetupChecklistProps {
  hasProducts: boolean;
  hasBusinessInfo: boolean;
  hasChannel: boolean;
  publicKey: string;
  workspaceName: string;
}

export function SetupChecklist({
  hasProducts,
  hasBusinessInfo,
  hasChannel,
  publicKey,
  workspaceName,
}: SetupChecklistProps) {
  const steps = [
    {
      done: hasProducts,
      title: "১. পণ্য যোগ করুন",
      enTitle: "Add at least 1 Product",
      description: "পণ্যের নাম, দাম, সাইজ/কালার ও ছবি দিন (অথবা CSV আপলোড করুন)।",
      href: "/dashboard/products",
      cta: "পণ্য যোগ করুন",
      icon: Package,
    },
    {
      done: hasBusinessInfo,
      title: "২. ব্যবসার তথ্য ও ডেলিভারি চার্জ",
      enTitle: "Business & Delivery Info",
      description: "বিকাশ নম্বর, পেমেন্ট নিয়ম ও ঢাকার ভেতরে/বাইরে ডেলিভারি চার্জ সেট করুন।",
      href: "/dashboard/settings",
      cta: "তথ্য সেট করুন",
      icon: Settings2,
    },
    {
      done: hasChannel,
      title: "৩. চ্যানেল কানেক্ট করুন",
      enTitle: "Connect Facebook / Instagram / Web",
      description: "Facebook Page, Instagram বা Website Widget এক ক্লিকে কানেক্ট করুন।",
      href: "/dashboard/channels",
      cta: "চ্যানেল কানেক্ট",
      icon: Plug,
    },
  ];

  const completed = steps.filter((s) => s.done).length;
  // Auto-hide once all 3 steps are completed.
  if (completed === steps.length) return null;

  return (
    <Card className="mb-6 border-amber-400/40 bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-card">
      <CardHeader className="flex flex-col gap-4 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="warning">৩ ধাপে সেটআপ · {completed}/3 সম্পন্ন</Badge>
          </div>
          <CardTitle className="mt-2 text-lg text-white">মাত্র ৫ মিনিটে আপনার AI সেলস অ্যাসিস্ট্যান্ট চালু করুন</CardTitle>
          <CardDescription className="text-amber-100/80">
            নিচের ৩টি কাজ শেষ করলেই বট অটোমেটিক কাস্টমারদের উত্তর দেওয়া ও অর্ডার নেওয়া শুরু করবে।
          </CardDescription>
        </div>
        <SandboxChat
          publicKey={publicKey}
          workspaceName={workspaceName}
          trigger={
            <Button variant="default" className="shrink-0">
              <Sparkles className="h-4 w-4" /> পরীক্ষা করে দেখুন
            </Button>
          }
        />
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 md:grid-cols-3">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.title}
                className={cn(
                  "flex flex-col justify-between rounded-xl border p-4 transition-colors",
                  step.done
                    ? "border-emerald-500/35 bg-emerald-500/10"
                    : "border-amber-300/20 bg-black/25 hover:border-amber-300/50",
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
                  <p className="mt-3 font-semibold text-white" lang="bn">
                    {step.title}
                  </p>
                  <p className="text-[11px] font-medium text-amber-200/80">{step.enTitle}</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300" lang="bn">
                    {step.description}
                  </p>
                </div>
                <div className="mt-4">
                  <Button asChild size="sm" variant={step.done ? "ghost" : "default"} className="w-full justify-between">
                    <Link href={step.href}>
                      {step.done ? "সম্পন্ন ✓" : step.cta}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
