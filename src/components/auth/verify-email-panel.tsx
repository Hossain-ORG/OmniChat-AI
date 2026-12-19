"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Inbox, Loader2, MailCheck, ShieldAlert } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { withTopLoader } from "@/components/shared/top-loader";
import { resendVerificationAction } from "@/server/actions/auth";
import { localDigits, pick, type Lang } from "@/lib/i18n";

const RESEND_AFTER_SECONDS = 60;

/** "Check your inbox" screen after sign-up (or after an unconfirmed login attempt). */
export function VerifyEmailPanel({ email, lang }: { email: string; lang: Lang }) {
  const t = (en: string, bn: string) => pick(lang, en, bn);
  const [cooldown, setCooldown] = useState(RESEND_AFTER_SECONDS);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const resend = async () => {
    if (!email) return;
    setBusy(true);
    const result = await withTopLoader(() => resendVerificationAction({ email }));
    setBusy(false);
    if (result.ok) {
      toast.success(result.message ?? t("Email sent again", "ইমেইল আবার পাঠানো হয়েছে"));
      setCooldown(RESEND_AFTER_SECONDS);
    } else toast.error(result.message);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.07] p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
            <MailCheck className="h-5 w-5" />
          </span>
          <div className="text-[14.5px] leading-relaxed text-slate-200">
            <p className="font-semibold text-white">{t("Confirmation link sent", "কনফার্মেশন লিংক পাঠানো হয়েছে")}</p>
            <p className="mt-1">
              {lang === "en" ? (
                <>
                  We sent a link to {email ? <span className="font-medium text-white">{email}</span> : "your email"}. Click it to confirm your email, then
                  you can log in. The link works for 24 hours.
                </>
              ) : (
                <>
                  {email ? <span className="font-medium text-white">{email}</span> : "আপনার ইমেইল"} ঠিকানায় একটি লিংক গেছে। লিংকে ক্লিক করে ইমেইল কনফার্ম করলেই
                  লগইন করতে পারবেন। লিংকটি ২৪ ঘণ্টা কাজ করবে।
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-amber-400/25 bg-amber-400/[0.07] p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-amber-300">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <div className="text-[14.5px] leading-relaxed text-slate-200">
            <p className="font-semibold text-white">{t("Not in your inbox? Check the Spam folder", "ইনবক্সে না পেলে Spam ফোল্ডার চেক করুন")}</p>
            <p className="mt-1">
              {lang === "en" ? (
                <>
                  If the email doesn’t arrive in a few minutes, look in <b className="text-white">Spam / Junk</b> and Gmail’s{" "}
                  <b className="text-white">Promotions</b> tab. If it’s in Spam, press “Not spam” so the next email lands in your inbox.
                </>
              ) : (
                <>
                  কয়েক মিনিটের মধ্যে ইমেইল না এলে <b className="text-white">Spam / Junk</b> আর Gmail-এর <b className="text-white">Promotions</b> ট্যাব দেখুন। Spam-এ পেলে
                  “Not spam” চাপুন, তাহলে পরের ইমেইল সরাসরি ইনবক্সে আসবে।
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      {email && (
        <Button type="button" variant="outline" className="h-11 w-full" disabled={cooldown > 0 || busy} onClick={resend}>
          {busy ? <Loader2 className="animate-spin" /> : <Inbox />}
          {cooldown > 0
            ? t(`Send again (${cooldown}s)`, `আবার পাঠান (${localDigits(cooldown, "bn")} সেকেন্ড)`)
            : t("Send the email again", "ইমেইল আবার পাঠান")}
        </Button>
      )}
      <Link href="/login" className="flex items-center justify-center gap-1.5 pt-1 text-sm text-muted-foreground hover:text-white">
        <ArrowLeft className="h-4 w-4" /> {t("Back to log in", "লগইনে ফিরে যান")}
      </Link>
    </div>
  );
}
