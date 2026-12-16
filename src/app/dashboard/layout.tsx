import Link from "next/link";
import type { ReactNode } from "react";
import { AlertTriangle, Ban, Megaphone, PowerOff } from "lucide-react";
import { LIVE_MEMBERSHIP, requireWorkspace, isSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { totalCredits } from "@/lib/credits";
import { getI18n } from "@/lib/i18n-server";
import { AppShell } from "@/components/app-shell/app-shell";
import { ProfileTypeOnboardingModal } from "@/components/merchant/profile-type-onboarding-modal";
import { SuspensionWatcher } from "@/components/app-shell/suspension-watcher";
import { Button } from "@/components/ui/button";
import { canEditModule, hasModule } from "@/lib/permissions";
import { countUnread } from "@/lib/notification-store";

export const dynamic = "force-dynamic";
/** Private panel: never indexed (robots.txt also disallows it). */
export const metadata = { robots: { index: false, follow: false } };

function Banner({ tone, icon, children, action }: { tone: "red" | "amber"; icon: ReactNode; children: ReactNode; action?: ReactNode }) {
  const cls =
    tone === "red"
      ? "border-rose-500/30 bg-gradient-to-r from-rose-500/15 to-rose-500/5 text-rose-100"
      : "border-amber-400/30 bg-gradient-to-r from-amber-400/15 to-amber-400/5 text-amber-100";
  return (
    <div className={`mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm backdrop-blur ${cls}`}>
      <span className="flex items-start gap-2.5 [&_svg]:mt-0.5 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0">
        {icon}
        <span>{children}</span>
      </span>
      {action}
    </div>
  );
}

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const { user, workspace, membership, access } = await requireWorkspace();
  const { lang, t } = await getI18n();
  const can = (m: Parameters<typeof hasModule>[1]) => hasModule(access, m);
  const zero = Promise.resolve(0);
  const [unread, unseenOrders, unseenBookings, unrepliedComments, unreadAnnouncements, unseenTopups, billingSetting, myWorkspaces, bellCount] = await Promise.all([
    can("inbox")
      ? prisma.conversation.count({
          where: { workspaceId: workspace.id, unreadCount: { gt: 0 }, NOT: { externalUserId: { startsWith: "sandbox_" } } },
        })
      : zero,
    can("orders") ? prisma.order.count({ where: { workspaceId: workspace.id, source: "AI", seenByHuman: false } }) : zero,
    can("bookings") ? prisma.booking.count({ where: { workspaceId: workspace.id, source: "AI", seenByHuman: false } }) : zero,
    can("comments")
      ? prisma.comment.count({ where: { workspaceId: workspace.id, status: { not: "REPLIED" }, seenByHuman: false } })
      : zero,
    can("announcements")
      ? prisma.announcement.count({
          where: { isPublished: true, reads: { none: { workspaceId: workspace.id } } },
        })
      : zero,
    can("billing")
      ? prisma.creditTopupRequest.count({
          where: { workspaceId: workspace.id, status: { in: ["APPROVED", "REJECTED"] }, seenByUser: false },
        })
      : zero,
    prisma.platformBillingSetting.findUnique({
      where: { id: "default" },
      select: {
        supportPhone: true,
        whatsappNumber: true,
        telegramHandle: true,
        supportEmail: true,
        supportNote: true,
        announcementText: true,
        announcementActive: true,
      },
    }),
    prisma.membership.findMany({
      where: { userId: user.id, ...LIVE_MEMBERSHIP },
      orderBy: { createdAt: "asc" },
      select: { role: true, workspace: { select: { id: true, name: true } } },
    }),
    // Same unread count as the bell (module-filtered for moderators).
    prisma.membership
      .findUnique({ where: { id: membership.id }, select: { createdAt: true } })
      .then((m) => countUnread({ kind: "member", userId: user.id, workspaceId: workspace.id, access, since: m?.createdAt ?? null })),
  ]);
  const credits = totalCredits(workspace);

  return (
    <AppShell
      variant="merchant"
      lang={lang}
      user={{ name: user.name, email: user.email, image: user.image, isSuperAdmin: isSuperAdmin(user), hasWorkspace: true }}
      workspace={{
        id: workspace.id,
        access,
        switchable: myWorkspaces.map((m) => ({
          id: m.workspace.id,
          name: m.workspace.name,
          role: m.role === "OWNER" ? ("OWNER" as const) : ("MODERATOR" as const),
        })),
        name: workspace.name,
        logoUrl: workspace.logoUrl,
        freeCredits: workspace.freeCredits,
        paidCredits: workspace.paidCredits,
        businessType: workspace.businessType,
      }}
      supportContact={billingSetting}
      unread={unread}
      unseenOrders={unseenOrders}
      unseenBookings={unseenBookings}
      unrepliedComments={unrepliedComments}
      unreadAnnouncements={unreadAnnouncements}
      unseenTopups={unseenTopups}
      bellCount={bellCount}
    >
      {billingSetting?.announcementActive && billingSetting.announcementText && (
        <div className="mb-6 flex items-center gap-2.5 rounded-2xl border border-[#7db4ff]/30 bg-gradient-to-r from-[#1f5bff]/15 via-[#9b1cff]/10 to-transparent px-4 py-3 text-sm text-slate-100 backdrop-blur">
          <Megaphone className="h-4 w-4 shrink-0 text-[#7db4ff]" />
          <span>{billingSetting.announcementText}</span>
        </div>
      )}
      {workspace.status === "SUSPENDED" && (
        <Banner tone="red" icon={<Ban />}>
          <strong>{t.banner.suspended}</strong> {t.banner.suspendedBody}
          {workspace.suspendedReason ? ` ${t.banner.reason} ${workspace.suspendedReason}` : ""} {t.banner.contact}
        </Banner>
      )}
      {workspace.status === "ACTIVE" && (workspace.needsCreditTopUp || credits === 0) && (
        <Banner
          tone="red"
          icon={<AlertTriangle />}
          action={
            canEditModule(access, "billing") ? (
              <Button asChild size="sm" variant="destructive">
                <Link href="/dashboard/topup">{lang === "bn" ? "টপ-আপ করুন" : "Top up"}</Link>
              </Button>
            ) : undefined
          }
        >
          <strong>{t.banner.noCredits}</strong> {t.banner.noCreditsBody}
        </Banner>
      )}
      {workspace.status === "ACTIVE" && !workspace.aiEnabled && (
        <Banner
          tone="amber"
          icon={<PowerOff />}
          action={
            canEditModule(access, "settings") ? (
              <Button asChild size="sm" variant="outline">
                <Link href="/dashboard/settings">{t.banner.enableAi}</Link>
              </Button>
            ) : undefined
          }
        >
          {t.banner.aiOff}
        </Banner>
      )}
      {!workspace.onboardingCompleted && access.role === "OWNER" && <ProfileTypeOnboardingModal lang={lang} />}
      <SuspensionWatcher />
      {children}
    </AppShell>
  );
}
