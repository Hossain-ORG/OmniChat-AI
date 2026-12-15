import { NextResponse, type NextRequest } from "next/server";
import { getApiMember } from "@/lib/auth";
import { allowedModules, hasModule } from "@/lib/permissions";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Returns unread counts and paginated persistent alerts (human attention + reviewed top-ups). */
export async function GET(req: NextRequest) {
  const member = await getApiMember();
  if (!member) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const offset = Math.max(0, Number.parseInt(req.nextUrl.searchParams.get("offset") ?? "0", 10) || 0);
  const limit = Math.min(20, Math.max(1, Number.parseInt(req.nextUrl.searchParams.get("limit") ?? "8", 10) || 8));

  const { workspaceId, access } = member;
  // A moderator only gets counts and alerts for the modules they can open.
  const can = {
    inbox: hasModule(access, "inbox"),
    orders: hasModule(access, "orders"),
    bookings: hasModule(access, "bookings"),
    comments: hasModule(access, "comments"),
    billing: hasModule(access, "billing"),
    announcements: hasModule(access, "announcements"),
  };
  const zero = Promise.resolve(0);
  const none = Promise.resolve([]);

  const now = new Date();
  const baseWhere = {
    workspaceId,
    NOT: { externalUserId: { startsWith: "sandbox_" } },
    unreadCount: { gt: 0 },
  };
  const fetchTake = offset + limit + 1;

  const [
    totalUnread,
    humanUnreadCount,
    humanConversations,
    reviewedTopups,
    unseenOrders,
    unseenBookings,
    unrepliedComments,
    unreadAnnouncements,
    unseenTopups,
    latestAnnouncement,
  ] = await Promise.all([
    can.inbox ? prisma.conversation.count({ where: baseWhere }) : zero,
    can.inbox
      ? prisma.conversation.count({
          where: {
            ...baseWhere,
            OR: [{ humanTakeover: true }, { aiPausedUntil: { gt: now } }],
          },
        })
      : zero,
    prisma.conversation.findMany({
      where: {
        workspaceId,
        NOT: { externalUserId: { startsWith: "sandbox_" } },
        OR: [{ humanTakeover: true }, { aiPausedUntil: { gt: now } }, { takeoverReason: { not: null } }],
      },
      orderBy: { lastMessageAt: "desc" },
      take: can.inbox ? fetchTake : 0,
      select: {
        id: true,
        customerName: true,
        externalUserId: true,
        takeoverReason: true,
        unreadCount: true,
        lastMessageAt: true,
        channel: { select: { type: true } },
        messages: {
          where: { role: { in: ["CUSTOMER", "SYSTEM"] } },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { id: true, role: true, content: true, createdAt: true },
        },
      },
    }),
    prisma.creditTopupRequest.findMany({
      where: { workspaceId, status: { in: ["APPROVED", "REJECTED"] } },
      orderBy: [{ reviewedAt: "desc" }, { updatedAt: "desc" }],
      take: can.billing ? fetchTake : 0,
      select: {
        id: true,
        status: true,
        packageName: true,
        amountBdt: true,
        credits: true,
        adminNote: true,
        seenByUser: true,
        reviewedAt: true,
        updatedAt: true,
      },
    }),
    can.orders ? prisma.order.count({ where: { workspaceId, source: "AI", seenByHuman: false } }) : zero,
    can.bookings ? prisma.booking.count({ where: { workspaceId, source: "AI", seenByHuman: false } }) : zero,
    can.comments
      ? prisma.comment.count({ where: { workspaceId, status: { not: "REPLIED" }, seenByHuman: false } })
      : zero,
    can.announcements ? prisma.announcement.count({ where: { isPublished: true, reads: { none: { workspaceId } } } }) : zero,
    can.billing
      ? prisma.creditTopupRequest.count({
          where: { workspaceId, status: { in: ["APPROVED", "REJECTED"] }, seenByUser: false },
        })
      : zero,
    can.announcements
      ? prisma.announcement.findFirst({
      where: { isPublished: true, reads: { none: { workspaceId } } },
      orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
      select: { id: true, title: true, description: true, category: true, publishedAt: true },
    })
      : Promise.resolve(null),
  ]);

  const humanAlerts = humanConversations.map((c) => {
    const latest = c.messages[0];
    return {
      kind: "human" as const,
      id: c.id,
      href: `/dashboard/inbox?c=${c.id}`,
      customerName: c.customerName ?? `Visitor ${c.externalUserId.slice(-5)}`,
      channelType: c.channel.type,
      unread: c.unreadCount > 0,
      unreadCount: c.unreadCount,
      isHandoff: Boolean(c.takeoverReason),
      takeoverReason: c.takeoverReason,
      preview: latest?.content ?? "",
      eventKey: `${c.id}:${latest?.id ?? c.lastMessageAt.toISOString()}`,
      lastMessageAt: c.lastMessageAt.toISOString(),
    };
  });

  const topupAlerts = reviewedTopups.map((t) => {
    const ts = (t.reviewedAt ?? t.updatedAt).toISOString();
    return {
      kind: "topup" as const,
      id: `topup:${t.id}`,
      href: "/dashboard/topup",
      customerName: t.packageName,
      channelType: "WEB" as const,
      unread: !t.seenByUser,
      unreadCount: t.seenByUser ? 0 : 1,
      topupStatus: t.status as "APPROVED" | "REJECTED",
      credits: t.credits,
      amountBdt: t.amountBdt,
      adminNote: t.adminNote,
      preview: t.adminNote ?? "",
      eventKey: `topup:${t.id}:${t.status}`,
      lastMessageAt: ts,
    };
  });

  const merged = [...humanAlerts, ...topupAlerts].sort(
    (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
  );
  const alerts = merged.slice(offset, offset + limit);
  const hasMore = merged.length > offset + limit;
  const bellCount = humanUnreadCount + unseenTopups;

  return NextResponse.json({
    workspaceId,
    pusher: env.pusherEnabled ? { key: env.pusherKey!, cluster: env.pusherCluster! } : null,
    vapidPublicKey: env.vapidPublicKey ?? null,
    mutedNotifications: member.mutedNotifications,
    modules: allowedModules(access),
    role: access.role,
    userId: member.user.id,
    totalUnread,
    humanUnreadCount,
    bellCount,
    unseenOrders,
    unseenBookings,
    unrepliedComments,
    unreadAnnouncements,
    unseenTopups,
    hasMore,
    latestAnnouncement: latestAnnouncement
      ? {
          id: latestAnnouncement.id,
          title: latestAnnouncement.title,
          preview: latestAnnouncement.description.replace(/\s+/g, " ").trim().slice(0, 120),
          category: latestAnnouncement.category,
        }
      : null,
    alerts,
  });
}

/** Marks all unread conversations and unseen reviewed top-ups in the active workspace as read. */
export async function POST() {
  const member = await getApiMember();
  if (!member) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { workspaceId, access } = member;

  await Promise.all([
    hasModule(access, "inbox")
      ? prisma.conversation.updateMany({
          where: { workspaceId, unreadCount: { gt: 0 } },
          data: { unreadCount: 0 },
        })
      : null,
    hasModule(access, "billing")
      ? prisma.creditTopupRequest.updateMany({
          where: { workspaceId, status: { in: ["APPROVED", "REJECTED"] }, seenByUser: false },
          data: { seenByUser: true },
        })
      : null,
  ]);

  return NextResponse.json({ ok: true, totalUnread: 0, humanUnreadCount: 0, unseenTopups: 0, bellCount: 0 });
}
