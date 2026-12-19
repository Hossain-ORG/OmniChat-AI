import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LIVE_MEMBERSHIP, isSuperAdmin, requireUser } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { emailKey } from "@/lib/email-key";
import { normalizeEmail } from "@/lib/team";
import { env } from "@/lib/env";
import { AuthLayout } from "@/components/auth/auth-layout";
import { WelcomePanel } from "@/components/lifecycle/welcome-panel";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Welcome" : "স্বাগতম", robots: { index: false } };
}
export const dynamic = "force-dynamic";

/** A signed-in account that is in no workspace: start a business, join a waiting invite, wait, or delete the account. */
export default async function WelcomePage() {
  const [user, lang] = await Promise.all([requireUser(), getLang()]);
  const bn = lang === "bn";
  const inWorkspace = await prisma.membership.count({ where: { userId: user.id, ...LIVE_MEMBERSHIP } });
  if (inWorkspace > 0) redirect("/dashboard");

  const [claim, invite] = await Promise.all([
    prisma.freeCreditClaim.findUnique({ where: { emailKey: emailKey(user.email) }, select: { emailKey: true } }),
    prisma.memberInvite.findFirst({
      where: { email: normalizeEmail(user.email), acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      select: { workspace: { select: { name: true } }, invitedBy: { select: { name: true } } },
    }),
  ]);

  const firstName = user.name.split(" ")[0];
  return (
    <AuthLayout
      lang={lang}
      title={bn ? `স্বাগতম, ${firstName}!` : `Welcome, ${firstName}!`}
      subtitle={
        bn
          ? "আপনি এখন কোনো ব্যবসা বা টিমে নেই। এই অ্যাকাউন্টটি দিয়ে নিজের ব্যবসা খুলতে চান?"
          : "You're not in any business or team right now. Would you like to open your own business with this account?"
      }
    >
      <WelcomePanel
        lang={lang}
        email={user.email}
        freeCredits={claim ? 0 : env.defaultFreeCredits}
        invite={invite ? { workspaceName: invite.workspace.name, inviterName: invite.invitedBy.name } : null}
        isSuperAdmin={isSuperAdmin(user)}
      />
    </AuthLayout>
  );
}
