import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { AuthLayout } from "@/components/auth/auth-layout";
import { ConfirmEmailButton } from "@/components/auth/confirm-email-button";
import { Button } from "@/components/ui/button";
import { findValidVerifyToken } from "@/lib/email-verification";
import { getLang } from "@/lib/i18n-server";
import { pick } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  return { title: pick(await getLang(), "Confirm email", "ইমেইল কনফার্ম"), robots: { index: false } };
}
export const dynamic = "force-dynamic";

export default async function ConfirmEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const [{ token = "" }, lang] = await Promise.all([searchParams, getLang()]);
  const valid = await findValidVerifyToken(token);
  const t = (en: string, bn: string) => pick(lang, en, bn);

  if (!valid) {
    return (
      <AuthLayout
        lang={lang}
        title={t("This link no longer works", "লিংকটি আর কাজ করছে না")}
        subtitle={t(
          "The confirmation link has expired, was already used, or wasn’t copied correctly.",
          "কনফার্মেশন লিংকের মেয়াদ শেষ, আগেই ব্যবহার হয়েছে, অথবা লিংকটি ঠিকমতো কপি হয়নি।",
        )}
      >
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-400/25 bg-amber-400/[0.07] p-5 text-[14.5px] leading-relaxed text-slate-200">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <p>
              {t(
                "If you already confirmed your email, just log in. Otherwise try logging in, and you can send a new confirmation link from there.",
                "ইমেইল আগেই কনফার্ম করে থাকলে সরাসরি লগইন করুন। না হলে লগইন করার চেষ্টা করুন, সেখান থেকে নতুন কনফার্মেশন লিংক পাঠাতে পারবেন।",
              )}
            </p>
          </div>
          <Button asChild className="h-11 w-full text-[15px]">
            <Link href="/login">{t("Log in", "লগইন করুন")}</Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      lang={lang}
      title={t("Confirm your email", "ইমেইল কনফার্ম করুন")}
      subtitle={t("Press the button below and your account is ready.", "নিচের বাটনে চাপ দিলেই আপনার অ্যাকাউন্ট চালু হয়ে যাবে।")}
    >
      <ConfirmEmailButton token={token} lang={lang} />
    </AuthLayout>
  );
}
