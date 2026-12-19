import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, MailCheck, Users } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { getLang } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { normalizePermissions, permissionLabel } from "@/lib/permissions";
import { canAddWorkspace, findInviteByToken, inviteState, normalizeEmail } from "@/lib/team";
import { WORKSPACE_LIMIT_BN, WORKSPACE_LIMIT_EN } from "@/lib/account-lifecycle";
import { AuthLayout } from "@/components/auth/auth-layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GoogleIcon } from "@/components/shared/brand-icons";
import { AcceptInviteButton } from "@/components/team/accept-invite-button";
import { logoutAction } from "@/server/actions/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Team invite" : "টিম ইনভাইট", robots: { index: false, follow: false } };
}
export const dynamic = "force-dynamic";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const [{ token }, user, lang] = await Promise.all([params, getCurrentUser(), getLang()]);
  const bn = lang === "bn";
  const invite = await findInviteByToken(token);
  const state = inviteState(invite);

  // Already accepted: the invitee just needs to log in (or is in already). Not a "new link" case.
  if (invite && state === "accepted") {
    const isMember =
      user &&
      (await prisma.membership.findUnique({
        where: { userId_workspaceId: { userId: user.id, workspaceId: invite.workspaceId } },
        select: { id: true },
      }));
    if (isMember) redirect("/dashboard");
    return (
      <AuthLayout
        lang={lang}
        title={bn ? "ইনভাইট আগেই গ্রহণ করা হয়েছে" : "Invite already accepted"}
        subtitle={bn ? `${invite.workspace.name}-এর টিমে এই ইনভাইট দিয়ে আগেই যোগ দেওয়া হয়েছে।` : `This invite was already used to join ${invite.workspace.name}.`}
      >
        <div className="flex items-start gap-3 rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-4 text-sm">
          <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          <p>
            {bn
              ? `আপনি যদি ${invite.email} দিয়ে যোগ দিয়ে থাকেন, শুধু লগইন করুন। নতুন লিংক লাগবে না।`
              : `If you joined with ${invite.email}, just log in. You don't need a new link.`}
          </p>
        </div>
        <Button asChild className="mt-4 w-full">
          <Link href={user ? "/dashboard" : "/login"}>{user ? (bn ? "ড্যাশবোর্ডে যান" : "Go to dashboard") : bn ? "লগইন করুন" : "Log in"}</Link>
        </Button>
      </AuthLayout>
    );
  }

  if (!invite || state !== "valid") {
    const reason = {
      missing: bn ? "লিংকটি সঠিক নয়।" : "This link is not valid.",
      expired: bn ? "ইনভাইটের মেয়াদ শেষ হয়ে গেছে।" : "This invite has expired.",
      revoked: bn ? "ইনভাইটটি বাতিল করা হয়েছে।" : "This invite was revoked.",
      accepted: bn ? "ইনভাইটটি আগেই ব্যবহার করা হয়েছে।" : "This invite was already used.",
      valid: "",
    }[state];
    return (
      <AuthLayout lang={lang} title={bn ? "ইনভাইট কাজ করছে না" : "Invite not available"} subtitle={reason}>
        <div className="flex items-start gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <p>{bn ? "যিনি ইনভাইট পাঠিয়েছেন তাঁকে নতুন লিংক পাঠাতে বলুন।" : "Ask the person who invited you for a new link."}</p>
        </div>
        <Button asChild variant="outline" className="mt-4 w-full">
          <Link href={user ? "/dashboard" : "/login"}>{user ? (bn ? "ড্যাশবোর্ডে যান" : "Go to dashboard") : bn ? "লগইন" : "Log in"}</Link>
        </Button>
      </AuthLayout>
    );
  }

  const modules = normalizePermissions(invite.permissions);
  const inviter = invite.invitedBy.name;
  const header = (
    <div className="mb-5 rounded-2xl border bg-muted/40 p-4">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Users className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{invite.workspace.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {bn ? `${inviter} আপনাকে মডারেটর হিসেবে ইনভাইট করেছেন` : `${inviter} invited you as a moderator`}
          </p>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">{bn ? "যেসব অংশ দেখতে পারবেন:" : "You will have access to:"}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {modules.map((m) => (
          <Badge key={m} variant="secondary">
            {permissionLabel(m, lang)}
          </Badge>
        ))}
      </div>
      <p className="mt-3 break-all text-xs text-muted-foreground">
        {bn ? "ইনভাইট ইমেইল: " : "Invited email: "}
        <span className="font-medium text-foreground">{invite.email}</span>
      </p>
    </div>
  );

  if (user) {
    const matches = normalizeEmail(user.email) === normalizeEmail(invite.email);
    const alreadyMember =
      matches &&
      (await prisma.membership.count({ where: { userId: user.id, workspaceId: invite.workspaceId } })) > 0;
    // One email = one workspace: say so before they press Join.
    const blocked = matches && !alreadyMember && !(await canAddWorkspace(user.id));
    return (
      <AuthLayout
        lang={lang}
        title={bn ? "টিমে যোগ দিন" : "Join the team"}
        subtitle={bn ? `${invite.workspace.name} আপনাকে মডারেটর হিসেবে ইনভাইট করেছে।` : `${invite.workspace.name} invited you as a moderator.`}
      >
        {header}
        {blocked ? (
          <div className="space-y-3">
            <div className="flex items-start gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <p>{bn ? WORKSPACE_LIMIT_BN : WORKSPACE_LIMIT_EN}</p>
            </div>
            <Button asChild variant="outline" className="w-full">
              <Link href="/dashboard">{bn ? "আমার ড্যাশবোর্ডে যান" : "Go to my dashboard"}</Link>
            </Button>
          </div>
        ) : matches ? (
          <AcceptInviteButton token={token} lang={lang} alreadyMember={alreadyMember} />
        ) : (
          <div className="space-y-3">
            <div className="flex items-start gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <p>
                {bn
                  ? `আপনি ${user.email} দিয়ে লগইন করা আছেন, কিন্তু ইনভাইটটি ${invite.email}-এর জন্য। লগআউট করে ওই ইমেইল দিয়ে লগইন করুন।`
                  : `You're signed in as ${user.email}, but this invite is for ${invite.email}. Log out and sign in with that email.`}
              </p>
            </div>
            <form action={logoutAction}>
              <Button type="submit" variant="outline" className="w-full">
                {bn ? "লগআউট" : "Log out"}
              </Button>
            </form>
          </div>
        )}
      </AuthLayout>
    );
  }

  const base = `/invite/${encodeURIComponent(token)}/continue`;
  return (
    <AuthLayout
      lang={lang}
      title={bn ? "টিমে যোগ দিন" : "Join the team"}
      subtitle={bn ? "যোগ দিতে ইনভাইটের ইমেইল দিয়ে লগইন করুন বা অ্যাকাউন্ট খুলুন।" : "Sign in or create an account with the invited email to join."}
    >
      {header}
      <div className="space-y-2.5">
        {env.googleOAuthEnabled && (
          <Button asChild variant="outline" className="h-11 w-full font-medium">
            <a href={`${base}?to=google`}>
              <GoogleIcon /> {bn ? "Google দিয়ে যোগ দিন" : "Join with Google"}
            </a>
          </Button>
        )}
        <Button asChild className="h-11 w-full">
          <a href={`${base}?to=login`}>{bn ? "আগে থেকে অ্যাকাউন্ট আছে: লগইন" : "I have an account: log in"}</a>
        </Button>
        <Button asChild variant="outline" className="h-11 w-full">
          <a href={`${base}?to=register`}>
            <MailCheck /> {bn ? "নতুন অ্যাকাউন্ট খুলুন" : "Create an account"}
          </a>
        </Button>
      </div>
      <p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground">
        {bn
          ? "Google দিয়ে এলে সাথে সাথে যোগ হবেন। নতুন অ্যাকাউন্ট খুললে ইমেইল কনফার্ম করার পর যোগ হবেন। একটি ইমেইল দিয়ে একটিই ব্যবসা বা একটিই টিম, তাই যে ইমেইলে আপনার নিজের ব্যবসা আছে সেটা দিয়ে যোগ দেওয়া যাবে না।"
          : "With Google you join right away. With a new account you join after confirming your email. One email is one business or one team, so an email that already runs a business can't join."}
      </p>
    </AuthLayout>
  );
}
