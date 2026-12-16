import { requireOwner } from "@/lib/auth";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { normalizePermissions } from "@/lib/permissions";
import { moderatorLimit } from "@/lib/team";
import { PageHeader } from "@/components/shared/page-header";
import { TeamManager } from "@/components/team/team-manager";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Team", "টিম");

export default async function TeamPage() {
  const [{ workspace }, { lang }] = await Promise.all([requireOwner(), getI18n()]);
  const bn = lang === "bn";
  const now = new Date();

  const [members, invites, limit] = await Promise.all([
    prisma.membership.findMany({
      where: { workspaceId: workspace.id },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        role: true,
        permissions: true,
        createdAt: true,
        lastActiveAt: true,
        user: { select: { id: true, name: true, email: true, image: true, emailVerified: true, lastLoginAt: true } },
      },
    }),
    prisma.memberInvite.findMany({
      where: { workspaceId: workspace.id, acceptedAt: null, revokedAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, permissions: true, expiresAt: true, createdAt: true },
    }),
    moderatorLimit(workspace.id),
  ]);

  // Last 30 days, per member: replies sent, order/booking changes, chats they hold, all logged actions.
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [replies, changes, allActivity, openChats] = await Promise.all([
    prisma.message.groupBy({
      by: ["actorUserId"],
      where: { workspaceId: workspace.id, role: "AGENT", actorUserId: { not: null }, createdAt: { gte: since } },
      _count: { _all: true },
    }),
    prisma.activityLog.groupBy({
      by: ["actorUserId"],
      where: { workspaceId: workspace.id, createdAt: { gte: since }, action: { startsWith: "order." } },
      _count: { _all: true },
    }),
    prisma.activityLog.groupBy({
      by: ["actorUserId"],
      where: { workspaceId: workspace.id, createdAt: { gte: since } },
      _count: { _all: true },
    }),
    prisma.conversation.groupBy({
      by: ["assignedToId"],
      where: { workspaceId: workspace.id, assignedToId: { not: null } },
      _count: { _all: true },
    }),
  ]);
  const bookingChanges = await prisma.activityLog.groupBy({
    by: ["actorUserId"],
    where: { workspaceId: workspace.id, createdAt: { gte: since }, action: { startsWith: "booking." } },
    _count: { _all: true },
  });
  const toMap = <K extends string>(rows: ({ _count: { _all: number } } & Record<K, string | null>)[], key: K) =>
    new Map(rows.map((r) => [r[key], r._count._all]));
  const replyMap = toMap(replies, "actorUserId");
  const orderMap = toMap(changes, "actorUserId");
  const bookingMap = toMap(bookingChanges, "actorUserId");
  const activityMap = toMap(allActivity, "actorUserId");
  const chatMap = toMap(openChats, "assignedToId");
  const statsFor = (userId: string) => ({
    replies: replyMap.get(userId) ?? 0,
    orderChanges: (orderMap.get(userId) ?? 0) + (bookingMap.get(userId) ?? 0),
    activity: activityMap.get(userId) ?? 0,
    openChats: chatMap.get(userId) ?? 0,
  });

  // Invitees who opened an account but haven't confirmed the email yet (they join on confirmation).
  const signedUp = invites.length
    ? await prisma.user.findMany({
        // No membership at all = signed up from the invite. Someone who opened their own business
        // with this email (e.g. a mistaken invite) has a membership and is not "joining".
        where: { email: { in: invites.map((i) => i.email) }, emailVerified: false, memberships: { none: {} } },
        select: { email: true },
      })
    : [];
  const awaitingConfirm = new Set(signedUp.map((u) => u.email.toLowerCase()));

  const moderators = members.filter((m) => m.role !== "OWNER");
  const activeInvites = invites.filter((i) => i.expiresAt > now);

  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow={bn ? "টিম" : "Team"}
        title={bn ? "টিম ও মডারেটর" : "Team & moderators"}
        description={
          bn
            ? "মডারেটর যোগ করুন এবং প্রত্যেকে কোন কোন অংশ দেখতে ও চালাতে পারবেন তা ঠিক করে দিন।"
            : "Add moderators and choose which parts of the dashboard each one can use."
        }
      />
      <TeamManager
        lang={lang}
        businessName={workspace.name}
        maxModerators={limit}
        seatsUsed={moderators.length + activeInvites.length}
        members={members.map((m) => ({
          id: m.id,
          role: m.role === "OWNER" ? "OWNER" : "MODERATOR",
          permissions: normalizePermissions(m.permissions),
          name: m.user.name,
          email: m.user.email,
          image: m.user.image,
          userId: m.user.id,
          joinedAt: m.createdAt.toISOString(),
          lastActiveAt: m.lastActiveAt?.toISOString() ?? null,
          emailVerified: m.user.emailVerified,
          lastLoginAt: m.user.lastLoginAt?.toISOString() ?? null,
          stats: statsFor(m.user.id),
        }))}
        invites={invites.map((i) => ({
          id: i.id,
          email: i.email,
          permissions: normalizePermissions(i.permissions),
          expiresAt: i.expiresAt.toISOString(),
          expired: i.expiresAt <= now,
          awaitingConfirm: awaitingConfirm.has(i.email.toLowerCase()),
        }))}
      />
    </div>
  );
}
