import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { AuthLayout } from "@/components/auth/auth-layout";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { Button } from "@/components/ui/button";
import { findValidResetToken } from "@/lib/password-reset";
import { getLang } from "@/lib/i18n-server";
import { pick } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  return { title: pick(await getLang(), "New password", "নতুন পাসওয়ার্ড"), robots: { index: false } };
}
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const [{ token = "" }, lang] = await Promise.all([searchParams, getLang()]);
  const valid = await findValidResetToken(token);
  const t = (en: string, bn: string) => pick(lang, en, bn);

  if (!valid) {
    return (
      <AuthLayout
        lang={lang}
        title={t("This link no longer works", "লিংকটি আর কাজ করছে না")}
        subtitle={t(
          "The reset link has expired, was already used, or wasn’t copied correctly.",
          "রিসেট লিংকের মেয়াদ শেষ হয়ে গেছে, আগেই ব্যবহার হয়েছে, অথবা লিংকটি ঠিকমতো কপি হয়নি।",
        )}
      >
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-400/25 bg-amber-400/[0.07] p-5 text-[14.5px] leading-relaxed text-slate-200">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <p>
              {t(
                "Each link works once, for 30 minutes. Requesting a new link cancels the older ones, so use the newest email.",
                "প্রতিটি লিংক ৩০ মিনিট আর একবারই কাজ করে। নতুন লিংক নিলে আগের লিংকগুলো বাতিল হয়ে যায়, তাই সবচেয়ে নতুন ইমেইলটি ব্যবহার করুন।",
              )}
            </p>
          </div>
          <Button asChild className="h-11 w-full text-[15px]">
            <Link href="/forgot-password">{t("Get a new reset link", "নতুন রিসেট লিংক নিন")}</Link>
          </Button>
          <Link href="/login" className="block text-center text-sm text-muted-foreground hover:text-white">
            {t("Back to log in", "লগইনে ফিরে যান")}
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      lang={lang}
      title={t("Set a new password", "নতুন পাসওয়ার্ড সেট করুন")}
      subtitle={t("Choose a password you haven’t used anywhere else.", "এমন পাসওয়ার্ড দিন যা আগে কোথাও ব্যবহার করেননি।")}
    >
      <ResetPasswordForm token={token} lang={lang} />
    </AuthLayout>
  );
}
