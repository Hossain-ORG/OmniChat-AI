import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, homePathFor, readPendingInvite } from "@/lib/auth";
import { findInviteByToken, inviteState } from "@/lib/team";
import { env } from "@/lib/env";
import { AuthLayout } from "@/components/auth/auth-layout";
import { RegisterForm } from "@/components/auth/register-form";
import { GoogleButton } from "@/components/auth/google-button";
import { Separator } from "@/components/ui/separator";

export const metadata: Metadata = {
  title: "ফ্রি অ্যাকাউন্ট খুলুন",
  description: "ফ্রি ক্রেডিটসহ Aialap অ্যাকাউন্ট খুলুন: Facebook পেজ, Instagram আর ওয়েবসাইটে AI অটো রিপ্লাই ও অর্ডার নেওয়া কয়েক মিনিটেই চালু করুন। কার্ড লাগবে না।",
  alternates: { canonical: "/register" },
};

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) {
    const home = await homePathFor(user);
    if (home) redirect(home);
  }
  // Came from a team invite: join that business, no own business and no free credits.
  const inviteToken = await readPendingInvite();
  const found = inviteToken ? await findInviteByToken(inviteToken) : null;
  const invite = found && inviteState(found) === "valid" ? found : null;
  if (invite) {
    return (
      <AuthLayout
        title="টিমে যোগ দিতে অ্যাকাউন্ট খুলুন"
        subtitle={`${invite.workspace.name}-এর মডারেটর হিসেবে যোগ দিচ্ছেন। ইনভাইটের ইমেইল দিয়েই অ্যাকাউন্ট খুলতে হবে, আর ইমেইল কনফার্ম করলে তবেই টিমে যোগ হবেন।`}
        footer={
          <>
            আগেই অ্যাকাউন্ট আছে?{" "}
            <Link href="/login" className="font-medium text-primary hover:underline">
              লগইন করুন
            </Link>
          </>
        }
      >
        <RegisterForm inviteEmail={invite.email} />
      </AuthLayout>
    );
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
