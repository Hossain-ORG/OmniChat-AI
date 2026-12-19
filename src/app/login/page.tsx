import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser, homePathFor, readSuspendedNotice } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SuspendedDialog, type SuspendedInfo } from "@/components/auth/suspended-dialog";
import { getLang } from "@/lib/i18n-server";
import { pick } from "@/lib/i18n";
import { env } from "@/lib/env";
import { AuthLayout } from "@/components/auth/auth-layout";
import { LoginForm } from "@/components/auth/login-form";
import { GoogleButton } from "@/components/auth/google-button";
import { AuthErrorToast } from "@/components/auth/auth-error-toast";
import { Separator } from "@/components/ui/separator";

export async function generateMetadata(): Promise<Metadata> {
  const en = (await getLang()) === "en";
  return {
    title: en ? "Log in" : "লগইন",
    description: en
      ? "Log in to your Aialap dashboard: inbox, orders, bookings and AI settings in one place."
      : "Aialap ড্যাশবোর্ডে লগইন করুন: ইনবক্স, অর্ডার, বুকিং আর AI সেটিংস এক জায়গায়।",
    alternates: { canonical: "/login" },
  };
}

export const dynamic = "force-dynamic";

/** Reason + admin contacts for the "workspace suspended" dialog (only from the signed notice cookie, never the URL). */
async function loadSuspendedInfo(): Promise<SuspendedInfo | null> {
  const workspaceId = await readSuspendedNotice();
  if (!workspaceId) return null;
  const [workspace, contact] = await Promise.all([
    prisma.workspace.findUnique({ where: { id: workspaceId }, select: { name: true, status: true, suspendedReason: true } }),
    prisma.platformBillingSetting.findUnique({ where: { id: "default" }, select: { whatsappNumber: true, supportEmail: true, supportPhone: true } }),
  ]);
  if (!workspace || workspace.status !== "SUSPENDED") return null;
  return {
    workspaceName: workspace.name,
    reason: workspace.suspendedReason,
    whatsapp: contact?.whatsappNumber?.trim() || null,
    email: contact?.supportEmail?.trim() || null,
    phone: contact?.supportPhone?.trim() || null,
  };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ suspended?: string }> }) {
  const [user, lang, { suspended }] = await Promise.all([getCurrentUser(), getLang(), searchParams]);
  if (user) {
    const home = await homePathFor(user);
    if (home) redirect(home);
  }
  const suspendedInfo = suspended === "1" ? await loadSuspendedInfo() : null;
  const t = (en: string, bn: string) => pick(lang, en, bn);

  return (
    <AuthLayout
      lang={lang}
      title={t("Welcome back 👋", "আবার স্বাগতম 👋")}
      subtitle={t("Log in to your Aialap dashboard.", "আপনার Aialap ড্যাশবোর্ডে লগইন করুন।")}
      footer={
        <>
          {t("New to Aialap?", "Aialap-এ নতুন?")}{" "}
          <Link href="/register" className="font-semibold text-primary hover:underline">
            {t("Create a free account", "ফ্রি অ্যাকাউন্ট খুলুন")}
          </Link>
        </>
      }
    >
      <Suspense>
        <AuthErrorToast lang={lang} />
      </Suspense>
      {suspendedInfo && <SuspendedDialog info={suspendedInfo} lang={lang} />}
      <GoogleButton enabled={env.googleOAuthEnabled} label={t("Log in with Google", "Google দিয়ে লগইন করুন")} />
      <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
        <Separator className="flex-1" /> {t("or with email", "অথবা ইমেইল দিয়ে")} <Separator className="flex-1" />
      </div>
      <LoginForm lang={lang} />
    </AuthLayout>
  );
}
