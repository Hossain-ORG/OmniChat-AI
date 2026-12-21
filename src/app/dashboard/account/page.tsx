import { quietHoursFormValues } from "@/lib/quiet-hours";
import { BellRing, KeyRound, MonitorSmartphone, Trash2, UserRound } from "lucide-react";
import { currentSessionId, isSuperAdmin, requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { localDigits } from "@/lib/i18n";
import { ACCOUNT_SELF_RESTORE_DAYS } from "@/lib/account-lifecycle";
import { DeleteAccountButton } from "@/components/lifecycle/delete-account-button";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { NOTIFICATION_TYPES } from "@/lib/notification-prefs";
import { canReceiveNotification } from "@/lib/permissions";
import { MyNotificationsForm } from "@/components/team/my-notifications-form";
import { AccountTabs } from "@/components/merchant/account-tabs";
import { DevicesList, type DeviceRow } from "@/components/merchant/devices-list";
import { describeUserAgent } from "@/lib/user-agent";
import { LeaveTeamButton } from "@/components/team/leave-team-button";
import { PageHeader } from "@/components/shared/page-header";
import { PasswordForm, ProfileForm } from "@/components/merchant/account-forms";
import { ProfileAvatarEditor } from "@/components/merchant/profile-avatar-editor";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const generateMetadata = pageTitle("Account", "অ্যাকাউন্ট");

export default async function AccountPage() {
  const { user, workspace, membership, access } = await requireWorkspace();
  const bn = (await getI18n()).lang === "bn";
  const isCreator = workspace.businessType === "CONTENT_CREATOR";
  const notificationTypes = NOTIFICATION_TYPES.filter(
    (t) => canReceiveNotification(access, t) && !(isCreator && t === "orders"),
  );
  const { lang, t } = await getI18n();
  const a = t.account;
  const isOwner = access.role === "OWNER";
  const days = localDigits(ACCOUNT_SELF_RESTORE_DAYS, lang);
  const [teamCount, pendingTopups] = isOwner
    ? await Promise.all([
        prisma.membership.count({ where: { workspaceId: workspace.id, role: { not: "OWNER" } } }),
        prisma.creditTopupRequest.count({ where: { workspaceId: workspace.id, status: "PENDING" } }),
      ])
    : [0, 0];
  const [sessions, sid] = await Promise.all([
    prisma.userSession.findMany({
      where: { userId: user.id, revokedAt: null, lastSeenAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60_000) } },
      orderBy: { lastSeenAt: "desc" },
      take: 50,
    }),
    currentSessionId(),
  ]);
  const devices: DeviceRow[] = sessions
    .map((x) => ({
      id: x.id,
      ...describeUserAgent(x.userAgent),
      ip: x.ip,
      createdAt: x.createdAt.toISOString(),
      lastSeenAt: x.lastSeenAt.toISOString(),
      current: x.id === sid,
    }))
    .sort((p, q) => Number(q.current) - Number(p.current));

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow={a.eyebrow} title={a.title} description={a.sub} />

      <div className="mb-6 flex items-center gap-4 rounded-2xl border border-white/[0.07] bg-gradient-to-r from-[#1f5bff]/15 via-[#9b1cff]/10 to-[#ff4f8b]/10 p-5">
        <ProfileAvatarEditor name={user.name} image={user.image} orgName={workspace.name} lang={lang} />
        <div className="min-w-0">
          <p className="truncate text-xl font-semibold text-white">{user.name}</p>
          <p className="truncate text-sm text-slate-400">{user.email}</p>
          <p className="mt-1 text-xs text-slate-500">{workspace.name} · {lang === "bn" ? "ছবি বদলাতে ছবিতে চাপুন" : "Click the photo to change it"}</p>
        </div>
      </div>

      <AccountTabs
        lang={lang}
        profile={
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserRound className="h-4 w-4 text-[#7db4ff]" /> {a.profile}
                </CardTitle>
                <CardDescription>{a.profileSub}</CardDescription>
              </CardHeader>
              <CardContent>
                <ProfileForm lang={lang} name={user.name} email={user.email} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[#ff7aa8]" /> {a.password}
                </CardTitle>
                <CardDescription>{a.passwordSub}</CardDescription>
              </CardHeader>
              <CardContent>
                <PasswordForm lang={lang} hasPassword={!!user.passwordHash} />
              </CardContent>
            </Card>
            {access.role !== "OWNER" && (
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle>{bn ? "টিম" : "Team"}</CardTitle>
                  <CardDescription>
                    {bn ? `আপনি ${workspace.name}-এর মডারেটর।` : `You are a moderator of ${workspace.name}.`}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <LeaveTeamButton workspaceId={workspace.id} workspaceName={workspace.name} lang={lang} />
                </CardContent>
              </Card>
            )}
            {!isSuperAdmin(user) && (
              <Card className="lg:col-span-2 border-rose-500/20">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Trash2 className="h-4 w-4 text-rose-400" /> {bn ? "অ্যাকাউন্ট ডিলিট" : "Delete account"}
                  </CardTitle>
                  <CardDescription>
                    {isOwner
                      ? bn
                        ? `আপনার অ্যাকাউন্টের সাথে ${workspace.name} ব্যবসাটিও ডিলিট হবে। ${days} দিনের মধ্যে লগইন করলে ফিরিয়ে আনতে পারবেন।`
                        : `Deleting your account also deletes ${workspace.name}. Log in within ${ACCOUNT_SELF_RESTORE_DAYS} days to restore it.`
                      : bn
                        ? `আপনি টিম থেকে বাদ পড়বেন আর অ্যাকাউন্টটি ডিলিট হবে। ${days} দিনের মধ্যে লগইন করলে ফিরিয়ে আনতে পারবেন।`
                        : `You leave the team and the account is deleted. Log in within ${ACCOUNT_SELF_RESTORE_DAYS} days to restore it.`}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <DeleteAccountButton
                    lang={lang}
                    email={user.email}
                    owner={isOwner ? { workspaceName: workspace.name, teamCount, paidCredits: workspace.paidCredits, pendingTopups } : undefined}
                  />
                </CardContent>
              </Card>
            )}
          </div>
        }
        notifications={
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BellRing className="h-4 w-4 text-[#22d3a6]" /> {bn ? "আমার নোটিফিকেশন" : "My notifications"}
              </CardTitle>
              <CardDescription>
                {bn
                  ? `${workspace.name}-এ কোন নোটিফিকেশনে আপনি সাউন্ড আর সিস্টেম নোটিফিকেশন পাবেন। এটা শুধু আপনার জন্য, টিমের অন্যদের বদলাবে না।`
                  : `Which notifications in ${workspace.name} play a sound and show a system alert for you. This is just for you, not the rest of the team.`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MyNotificationsForm
                lang={lang}
                types={notificationTypes}
                muted={membership.mutedNotifications}
                quiet={quietHoursFormValues(membership)}
              />
            </CardContent>
          </Card>
        }
        devices={
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MonitorSmartphone className="h-4 w-4 text-[#7db4ff]" /> {bn ? "যেসব ডিভাইসে লগইন আছে" : "Where you're signed in"}
              </CardTitle>
              <CardDescription>
                {bn
                  ? "গত ৩০ দিনে যেসব ব্রাউজার বা ডিভাইস থেকে এই অ্যাকাউন্টে লগইন করা আছে। যেকোনোটা এখান থেকে লগআউট করে দিতে পারেন।"
                  : "Browsers and devices signed in to this account in the last 30 days. You can log any of them out here."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DevicesList devices={devices} lang={lang} />
            </CardContent>
          </Card>
        }
      />
    </div>
  );
}
