import type { Metadata } from "next";
import { AuthLayout } from "@/components/auth/auth-layout";
import { VerifyEmailPanel } from "@/components/auth/verify-email-panel";

export const metadata: Metadata = { title: "ইমেইল কনফার্ম করুন", robots: { index: false } };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email = "" } = await searchParams;
  const safeEmail = /^[^\s@]{1,64}@[^\s@]{1,190}$/.test(email) ? email : "";
  return (
    <AuthLayout title="ইমেইল চেক করুন 📬" subtitle="আর এক ধাপ বাকি! ইমেইল কনফার্ম করলেই আপনার অ্যাকাউন্ট চালু হয়ে যাবে।">
      <VerifyEmailPanel email={safeEmail} />
    </AuthLayout>
  );
}
