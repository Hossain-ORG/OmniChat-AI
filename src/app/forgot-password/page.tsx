import type { Metadata } from "next";
import { AuthLayout } from "@/components/auth/auth-layout";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = { title: "পাসওয়ার্ড ভুলে গেছেন", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthLayout title="পাসওয়ার্ড ভুলে গেছেন?" subtitle="অ্যাকাউন্টের ইমেইল দিন, নতুন পাসওয়ার্ড সেট করার লিংক পাঠিয়ে দিচ্ছি।">
      <ForgotPasswordForm />
    </AuthLayout>
  );
}
