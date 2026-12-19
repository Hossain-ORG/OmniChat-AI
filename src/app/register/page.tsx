import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, homePathFor, readPendingInvite } from "@/lib/auth";
import { findInviteByToken, inviteState } from "@/lib/team";
import { env } from "@/lib/env";
import { getLang } from "@/lib/i18n-server";
import { localDigits, pick } from "@/lib/i18n";
import { AuthLayout } from "@/components/auth/auth-layout";
import { RegisterForm } from "@/components/auth/register-form";
import { GoogleButton } from "@/components/auth/google-button";
import { Separator } from "@/components/ui/separator";

export async function generateMetadata(): Promise<Metadata> {
  const en = (await getLang()) === "en";
  return {
    title: en ? "Create a free account" : "ফ্রি অ্যাকাউন্ট খুলুন",
    description: en
      ? "Create an Aialap account with free credits: turn on AI auto-replies and order taking for your Facebook page, Instagram and website in minutes. No card needed."
      : "ফ্রি ক্রেডিটসহ Aialap অ্যাকাউন্ট খুলুন: Facebook পেজ, Instagram আর ওয়েবসাইটে AI অটো রিপ্লাই ও অর্ডার নেওয়া কয়েক মিনিটেই চালু করুন। কার্ড লাগবে না।",
    alternates: { canonical: "/register" },
  };
}

export default async function RegisterPage() {
  const [user, lang] = await Promise.all([getCurrentUser(), getLang()]);
  if (user) {
    const home = await homePathFor(user);
    if (home) redirect(home);
  }
  const t = (en: string, bn: string) => pick(lang, en, bn);
  const loginFooter = (
    <>
      {t("Already have an account?", "আগেই অ্যাকাউন্ট আছে?")}{" "}
      <Link href="/login" className="font-medium text-primary hover:underline">
        {t("Log in", "লগইন করুন")}
      </Link>
    </>
  );
  // Came from a team invite: join that business, no own business and no free credits.
  const inviteToken = await readPendingInvite();
  const found = inviteToken ? await findInviteByToken(inviteToken) : null;
  const invite = found && inviteState(found) === "valid" ? found : null;
  if (invite) {
    return (
      <AuthLayout
        lang={lang}
        title={t("Create an account to join the team", "টিমে যোগ দিতে অ্যাকাউন্ট খুলুন")}
        subtitle={t(
          `You are joining ${invite.workspace.name} as a moderator. Sign up with the invited email; you join the team once you confirm it.`,
          `${invite.workspace.name}-এর মডারেটর হিসেবে যোগ দিচ্ছেন। ইনভাইটের ইমেইল দিয়েই অ্যাকাউন্ট খুলতে হবে, আর ইমেইল কনফার্ম করলে তবেই টিমে যোগ হবেন।`,
        )}
        footer={loginFooter}
      >
        <RegisterForm inviteEmail={invite.email} lang={lang} />
      </AuthLayout>
    );
  }

  const legalQuery = lang === "bn" ? "?lang=bn" : "";
  return (
    <AuthLayout
      lang={lang}
      title={t("Create a free account 🚀", "ফ্রি অ্যাকাউন্ট খুলুন 🚀")}
      subtitle={t(
        `Start with ${env.defaultFreeCredits} free AI message credits, no payment setup needed.`,
        `${localDigits(env.defaultFreeCredits, "bn")}টি ফ্রি AI মেসেজ ক্রেডিট দিয়ে শুরু করুন, কোনো পেমেন্ট সেটআপ লাগবে না।`,
      )}
      footer={loginFooter}
    >
      <GoogleButton enabled={env.googleOAuthEnabled} label={t("Sign up with Google", "Google দিয়ে অ্যাকাউন্ট খুলুন")} />
      <p className="mt-2.5 text-center text-xs leading-relaxed text-muted-foreground">
        {t("By signing up with Google you accept our", "Google দিয়ে অ্যাকাউন্ট খুললে আপনি আমাদের")}{" "}
        <Link href={`/terms${legalQuery}`} target="_blank" className="text-primary hover:underline">
          {t("Terms", "শর্তাবলী")}
        </Link>{" "}
        {t("and", "ও")}{" "}
        <Link href={`/privacy${legalQuery}`} target="_blank" className="text-primary hover:underline">
          {t("Privacy Policy", "প্রাইভেসি পলিসি")}
        </Link>
        {t(".", " মেনে নিচ্ছেন।")}
      </p>
      <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
        <Separator className="flex-1" /> {t("or with email", "অথবা ইমেইল দিয়ে")} <Separator className="flex-1" />
      </div>
      <RegisterForm lang={lang} />
    </AuthLayout>
  );
}
