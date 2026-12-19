import type { Metadata } from "next";
import { AuthLayout } from "@/components/auth/auth-layout";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { getLang } from "@/lib/i18n-server";
import { pick } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  return { title: pick(await getLang(), "Forgot password", "পাসওয়ার্ড ভুলে গেছেন"), robots: { index: false } };
}

export default async function ForgotPasswordPage() {
  const lang = await getLang();
  return (
    <AuthLayout
      lang={lang}
      title={pick(lang, "Forgot your password?", "পাসওয়ার্ড ভুলে গেছেন?")}
      subtitle={pick(lang, "Enter your account email and we’ll send a link to set a new password.", "অ্যাকাউন্টের ইমেইল দিন, নতুন পাসওয়ার্ড সেট করার লিংক পাঠিয়ে দিচ্ছি।")}
    >
      <ForgotPasswordForm lang={lang} />
    </AuthLayout>
  );
}
