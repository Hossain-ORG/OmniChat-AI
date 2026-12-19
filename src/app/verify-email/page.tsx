import type { Metadata } from "next";
import { AuthLayout } from "@/components/auth/auth-layout";
import { VerifyEmailPanel } from "@/components/auth/verify-email-panel";
import { getLang } from "@/lib/i18n-server";
import { pick } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  return { title: pick(await getLang(), "Confirm your email", "ইমেইল কনফার্ম করুন"), robots: { index: false } };
}

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const [{ email = "" }, lang] = await Promise.all([searchParams, getLang()]);
  const safeEmail = /^[^\s@]{1,64}@[^\s@]{1,190}$/.test(email) ? email : "";
  return (
    <AuthLayout
      lang={lang}
      title={pick(lang, "Check your email 📬", "ইমেইল চেক করুন 📬")}
      subtitle={pick(lang, "One more step! Confirm your email and your account is ready.", "আর এক ধাপ বাকি! ইমেইল কনফার্ম করলেই আপনার অ্যাকাউন্ট চালু হয়ে যাবে।")}
    >
      <VerifyEmailPanel email={safeEmail} lang={lang} />
    </AuthLayout>
  );
}
