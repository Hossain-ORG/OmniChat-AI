"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Inbox, Loader2, MailCheck, ShieldAlert } from "lucide-react";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { handleActionResult } from "@/lib/form-feedback";
import { withTopLoader } from "@/components/shared/top-loader";
import { forgotPasswordSchema, type ForgotPasswordInput } from "@/lib/validations/auth";
import { requestPasswordResetAction } from "@/server/actions/auth";
import { localDigits, pick, type Lang } from "@/lib/i18n";

const RESEND_AFTER_SECONDS = 60;

export function ForgotPasswordForm({ lang }: { lang: Lang }) {
  const t = (en: string, bn: string) => pick(lang, en, bn);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const form = useForm<ForgotPasswordInput>({ resolver: zodResolver(forgotPasswordSchema), mode: "onChange", defaultValues: { email: "" } });

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = async (values: ForgotPasswordInput) => {
    const result = await withTopLoader(() => requestPasswordResetAction(values));
    if (handleActionResult(result, form) && result.ok) {
      setSentTo(values.email);
      setCooldown(RESEND_AFTER_SECONDS);
    }
  };
  const onSubmit = form.handleSubmit(send);

  if (sentTo) {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.07] p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
              <MailCheck className="h-5 w-5" />
            </span>
            <div className="text-[14.5px] leading-relaxed text-slate-200">
              <p className="font-semibold text-white">{t("Email sent", "ইমেইল পাঠানো হয়েছে")}</p>
              <p className="mt-1">
                {lang === "en" ? (
                  <>
                    If an account exists for <span className="font-medium text-white">{sentTo}</span>, a password reset link is on its way. The link works for 30
                    minutes.
                  </>
                ) : (
                  <>
                    <span className="font-medium text-white">{sentTo}</span> ঠিকানায় এই ইমেইলে অ্যাকাউন্ট থাকলে পাসওয়ার্ড রিসেট করার লিংক চলে গেছে। লিংকটি ৩০ মিনিট কাজ করবে।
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

        <Button
          type="button"
          variant="outline"
          className="h-11 w-full"
          disabled={cooldown > 0 || form.formState.isSubmitting}
          onClick={() => send({ email: sentTo })}
        >
          {form.formState.isSubmitting ? <Loader2 className="animate-spin" /> : <Inbox />}
          {cooldown > 0
            ? t(`Send again (${cooldown}s)`, `আবার পাঠান (${localDigits(cooldown, "bn")} সেকেন্ড)`)
            : t("Send the email again", "ইমেইল আবার পাঠান")}
        </Button>
        <button
          type="button"
          onClick={() => {
            setSentTo(null);
            setCooldown(0);
          }}
          className="w-full text-center text-sm text-muted-foreground hover:text-white"
        >
          {t("Try another email", "অন্য ইমেইল দিয়ে চেষ্টা করুন")}
        </button>
      </div>
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("Account email", "অ্যাকাউন্টের ইমেইল")}</FormLabel>
              <FormControl>
                <Input type="email" autoComplete="email" autoFocus placeholder={t("e.g. rakib@gadgethub.com.bd", "যেমন: rakib@gadgethub.com.bd")} className="h-11" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="h-11 w-full text-[15px]" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
          {t("Send reset link", "রিসেট লিংক পাঠান")}
        </Button>
        <Link href="/login" className="flex items-center justify-center gap-1.5 pt-1 text-sm text-muted-foreground hover:text-white">
          <ArrowLeft className="h-4 w-4" /> {t("Back to log in", "লগইনে ফিরে যান")}
        </Link>
      </form>
    </Form>
  );
}
