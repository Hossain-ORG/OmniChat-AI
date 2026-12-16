"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { localDigits, type Lang } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { InstagramIcon } from "@/components/shared/brand-icons";
import { confirmInstagramConnectAction } from "@/server/actions/channels";

/** After the Instagram login, when this account's earlier bonus would cost this business its free credits. */
export function InstagramCreditConfirm({ username, creditRisk, lang }: { username: string; creditRisk: number; lang: Lang }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [choice, setChoice] = useState<boolean | null>(null);

  function decide(accept: boolean) {
    setChoice(accept);
    startTransition(async () => {
      const res = await confirmInstagramConnectAction({ accept });
      if (res.ok) toast.success(res.message ?? "OK");
      else toast.error(res.message);
      router.replace("/dashboard/channels");
      router.refresh();
    });
  }

  return (
    <Card className="border-amber-400/40 bg-gradient-to-br from-amber-400/10 via-card to-card">
      <CardContent className="space-y-4 p-5">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
          <div className="min-w-0 text-sm">
            <p className="flex items-center gap-1.5 font-semibold text-white">
              <InstagramIcon className="h-4 w-4 text-fuchsia-300" /> {username}
            </p>
            <p className="mt-1 text-muted-foreground">
              {bn
                ? `এই Instagram অ্যাকাউন্টটি আগে অন্য একটি অ্যাকাউন্টে ফ্রি ক্রেডিট পেয়েছিল। একটি পেজে ফ্রি ক্রেডিট একবারই দেওয়া হয়, তাই কানেক্ট করলে এই ব্যবসার ${localDigits(creditRisk, lang)}টি ফ্রি ক্রেডিট কেটে নেওয়া হবে। কেনা (পেইড) ক্রেডিট কাটা হবে না।`
                : `This Instagram account already got free credits in another account. Free credits are given once per page, so connecting it removes ${creditRisk} free credits from this business. Paid credits are not touched.`}
            </p>
          </div>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" disabled={pending} onClick={() => decide(false)}>
            {pending && choice === false && <Loader2 className="animate-spin" />}
            {bn ? "কানেক্ট করব না" : "Don't connect"}
          </Button>
          <Button variant="destructive" disabled={pending} onClick={() => decide(true)}>
            {pending && choice === true && <Loader2 className="animate-spin" />}
            {bn ? "বুঝেছি, কানেক্ট করুন" : "I understand, connect"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
