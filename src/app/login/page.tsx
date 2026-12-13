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

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  const [user, lang] = await Promise.all([getCurrentUser(), getLang()]);
  if (user) {
    const home = await homePathFor(user);
    if (home) redirect(home);
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to your merchant dashboard."
      footer={
        <>
          New to OmniChat?{" "}
          <Link href="/register" className="font-medium text-primary hover:underline">
            Create a free workspace
          </Link>
        </>
      }
    >
      <Suspense>
        <AuthErrorToast lang={lang} />
      </Suspense>
      <GoogleButton enabled={env.googleOAuthEnabled} />
      <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-wider text-muted-foreground">
        <Separator className="flex-1" /> or with email <Separator className="flex-1" />
      </div>
      <LoginForm />
    </AuthLayout>
  );
}
