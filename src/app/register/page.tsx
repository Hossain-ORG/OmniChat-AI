import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, homePathFor } from "@/lib/auth";
import { env } from "@/lib/env";
import { AuthLayout } from "@/components/auth/auth-layout";
import { RegisterForm } from "@/components/auth/register-form";
import { GoogleButton } from "@/components/auth/google-button";
import { Separator } from "@/components/ui/separator";

export const metadata: Metadata = { title: "Create your workspace" };

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) {
    const home = await homePathFor(user);
    if (home) redirect(home);
  }

  return (
    <AuthLayout
      title="Create your workspace"
      subtitle={`Start with ${env.defaultFreeCredits} free AI message credits. No card required.`}
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <GoogleButton enabled={env.googleOAuthEnabled} label="Sign up with Google" />
      <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-wider text-muted-foreground">
        <Separator className="flex-1" /> or with email <Separator className="flex-1" />
      </div>
      <RegisterForm />
    </AuthLayout>
  );
}
