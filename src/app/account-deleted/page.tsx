import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readDeletedAccountNotice } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { deletionPhase, purgeAt, selfRestoreUntil } from "@/lib/account-lifecycle";
import { AuthLayout } from "@/components/auth/auth-layout";
import { AccountDeletedPanel } from "@/components/lifecycle/account-deleted-panel";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Account deleted" : "অ্যাকাউন্ট ডিলিট করা হয়েছে", robots: { index: false } };
}
export const dynamic = "force-dynamic";

/** Reached only after a correct login (password or Google) on an account that is being deleted. */
export default async function AccountDeletedPage() {
  const [userId, lang] = await Promise.all([readDeletedAccountNotice(), getLang()]);
  const bn = lang === "bn";
  const user = userId
    ? await prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true, status: true, deletionRequestedAt: true } })
    : null;
  if (!user || user.status !== "DELETION_PENDING" || !user.deletionRequestedAt) redirect("/login");

  const setting = await prisma.platformBillingSetting.findUnique({ where: { id: "default" }, select: { supportEmail: true } });
  const phase = deletionPhase(user.deletionRequestedAt);
  return (
    <AuthLayout
      lang={lang}
      title={bn ? "অ্যাকাউন্টটি ডিলিট করা হয়েছে" : "This account was deleted"}
      subtitle={
        phase === "self_restore"
          ? bn
            ? "আপনি অ্যাকাউন্টটি ডিলিট করেছিলেন। চাইলে এখনই ফিরিয়ে আনতে পারেন।"
            : "You deleted this account. You can still bring it back."
          : bn
            ? "নিজে ফিরিয়ে আনার সময় শেষ হয়ে গেছে।"
            : "The time to restore it yourself is over."
      }
    >
      <AccountDeletedPanel
        lang={lang}
        email={user.email}
        phase={phase}
        restoreUntil={selfRestoreUntil(user.deletionRequestedAt).toISOString()}
        purgeAt={purgeAt(user.deletionRequestedAt).toISOString()}
        supportEmail={setting?.supportEmail ?? null}
      />
    </AuthLayout>
  );
}
