import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser, homePathFor } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { env } from "@/lib/env";
import { AuthLayout } from "@/components/auth/auth-layout";
import { LoginForm } from "@/components/auth/login-form";
import { GoogleButton } from "@/components/auth/google-button";
import { AuthErrorToast } from "@/components/auth/auth-error-toast";
import { Separator } from "@/components/ui/separator";

export const metadata: Metadata = { title: "লগইন" };

export default async function LoginPage() {
  const [user, lang] = await Promise.all([getCurrentUser(), getLang()]);
  if (user) {
    const home = await homePathFor(user);
    if (home) redirect(home);
  }

  return (
    <AuthLayout
      title="আবার স্বাগতম 👋"
      subtitle="আপনার Aialap ড্যাশবোর্ডে লগইন করুন।"
      footer={
        <>
          Aialap-এ নতুন?{" "}
          <Link href="/register" className="font-semibold text-primary hover:underline">
            ফ্রি অ্যাকাউন্ট খুলুন
          </Link>
        </>
      }
    >
      <Suspense>
        <AuthErrorToast lang={lang} />
      </Suspense>
      <GoogleButton enabled={env.googleOAuthEnabled} label="Google দিয়ে লগইন করুন" />
      <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
        <Separator className="flex-1" /> অথবা ইমেইল দিয়ে <Separator className="flex-1" />
      </div>
      <LoginForm />
    </AuthLayout>
  );
}
