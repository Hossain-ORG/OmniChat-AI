import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { AuthLayout } from "@/components/auth/auth-layout";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { Button } from "@/components/ui/button";
import { findValidResetToken } from "@/lib/password-reset";

export const metadata: Metadata = { title: "নতুন পাসওয়ার্ড", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const valid = await findValidResetToken(token);

  if (!valid) {
    return (
      <AuthLayout title="লিংকটি আর কাজ করছে না" subtitle="রিসেট লিংকের মেয়াদ শেষ হয়ে গেছে, আগেই ব্যবহার হয়েছে, অথবা লিংকটি ঠিকমতো কপি হয়নি।">
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-400/25 bg-amber-400/[0.07] p-5 text-[14.5px] leading-relaxed text-slate-200">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <p>প্রতিটি লিংক ৩০ মিনিট আর একবারই কাজ করে। নতুন লিংক নিলে আগের লিংকগুলো বাতিল হয়ে যায়, তাই সবচেয়ে নতুন ইমেইলটি ব্যবহার করুন।</p>
          </div>
          <Button asChild className="h-11 w-full text-[15px]">
            <Link href="/forgot-password">নতুন রিসেট লিংক নিন</Link>
          </Button>
          <Link href="/login" className="block text-center text-sm text-muted-foreground hover:text-white">
            লগইনে ফিরে যান
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="নতুন পাসওয়ার্ড সেট করুন" subtitle="এমন পাসওয়ার্ড দিন যা আগে কোথাও ব্যবহার করেননি।">
      <ResetPasswordForm token={token} />
    </AuthLayout>
  );
}
