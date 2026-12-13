import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { AuthLayout } from "@/components/auth/auth-layout";
import { ConfirmEmailButton } from "@/components/auth/confirm-email-button";
import { Button } from "@/components/ui/button";
import { findValidVerifyToken } from "@/lib/email-verification";

export const metadata: Metadata = { title: "ইমেইল কনফার্ম", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ConfirmEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const valid = await findValidVerifyToken(token);

  if (!valid) {
    return (
      <AuthLayout title="লিংকটি আর কাজ করছে না" subtitle="কনফার্মেশন লিংকের মেয়াদ শেষ, আগেই ব্যবহার হয়েছে, অথবা লিংকটি ঠিকমতো কপি হয়নি।">
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-400/25 bg-amber-400/[0.07] p-5 text-[14.5px] leading-relaxed text-slate-200">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <p>ইমেইল আগেই কনফার্ম করে থাকলে সরাসরি লগইন করুন। না হলে লগইন করার চেষ্টা করুন, সেখান থেকে নতুন কনফার্মেশন লিংক পাঠাতে পারবেন।</p>
          </div>
          <Button asChild className="h-11 w-full text-[15px]">
            <Link href="/login">লগইন করুন</Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="ইমেইল কনফার্ম করুন" subtitle="নিচের বাটনে চাপ দিলেই আপনার অ্যাকাউন্ট চালু হয়ে যাবে।">
      <ConfirmEmailButton token={token} />
    </AuthLayout>
  );
}
