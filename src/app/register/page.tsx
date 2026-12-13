import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, homePathFor } from "@/lib/auth";
import { env } from "@/lib/env";
import { AuthLayout } from "@/components/auth/auth-layout";
import { RegisterForm } from "@/components/auth/register-form";
import { GoogleButton } from "@/components/auth/google-button";
import { Separator } from "@/components/ui/separator";

export const metadata: Metadata = { title: "ফ্রি অ্যাকাউন্ট খুলুন" };

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) {
    const home = await homePathFor(user);
    if (home) redirect(home);
  }

  return (
    <AuthLayout
      title="ফ্রি অ্যাকাউন্ট খুলুন 🚀"
      subtitle={`${env.defaultFreeCredits.toLocaleString("bn-BD")}টি ফ্রি AI মেসেজ ক্রেডিট দিয়ে শুরু করুন, কোনো পেমেন্ট সেটআপ লাগবে না।`}
      footer={
        <>
          আগেই অ্যাকাউন্ট আছে?{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            লগইন করুন
          </Link>
        </>
      }
    >
      <GoogleButton enabled={env.googleOAuthEnabled} label="Google দিয়ে অ্যাকাউন্ট খুলুন" />
      <p className="mt-2.5 text-center text-xs leading-relaxed text-muted-foreground">
        Google দিয়ে অ্যাকাউন্ট খুললে আপনি আমাদের{" "}
        <Link href="/terms" target="_blank" className="text-primary hover:underline">শর্তাবলী</Link> ও{" "}
        <Link href="/privacy" target="_blank" className="text-primary hover:underline">প্রাইভেসি পলিসি</Link> মেনে নিচ্ছেন।
      </p>
      <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
        <Separator className="flex-1" /> অথবা ইমেইল দিয়ে <Separator className="flex-1" />
      </div>
      <RegisterForm />
    </AuthLayout>
  );
}
