import { NextResponse, type NextRequest } from "next/server";
import { getApiMember } from "@/lib/auth";
import { allowedModules, hasModule } from "@/lib/permissions";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { getLang } from "@/lib/i18n-server";
import { countUnread, listNotifications, markNotificationsRead, type NotificationViewer } from "@/lib/notification-store";

export const dynamic = "force-dynamic";

/** Sidebar badge counts, plus the bell: stored notifications this member may see (src/lib/notification-store.ts). */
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

  const now = new Date();
  const baseWhere = {
    workspaceId,
    NOT: { externalUserId: { startsWith: "sandbox_" } },
    unreadCount: { gt: 0 },
  };
  const viewer: NotificationViewer = {
    kind: "member",
    userId: member.user.id,
    workspaceId,
    access,
    since: member.joinedAt,
  };
  const bn = (await getLang()) === "bn";

  const [
    totalUnread,
    humanUnreadCount,
    unseenOrders,
    unseenBookings,
    unrepliedComments,
    unreadAnnouncements,
    unseenTopups,
    latestAnnouncement,
    bellCount,
    page,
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
    countUnread(viewer),
    listNotifications(viewer, { offset, limit, bn }),
  ]);
  const hasMore = page.total > offset + limit;

  return NextResponse.json({
    workspaceId,
    pusher: env.pusherEnabled ? { key: env.pusherKey!, cluster: env.pusherCluster! } : null,
    vapidPublicKey: env.vapidPublicKey ?? null,
    mutedNotifications: member.mutedNotifications,
    quietHours:
      member.quietHoursStart != null && member.quietHoursEnd != null
        ? { start: member.quietHoursStart, end: member.quietHoursEnd }
        : null,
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
    items: page.items,
    latestAnnouncement: latestAnnouncement
      ? {
          id: latestAnnouncement.id,
          title: latestAnnouncement.title,
          preview: latestAnnouncement.description.replace(/\s+/g, " ").trim().slice(0, 120),
          category: latestAnnouncement.category,
        }
      : null,
  });
}

/**
 * Marks one notification (`{ id }`) or all of them as read for this member. Chats, orders and
 * top-ups keep their own "seen" state; this only clears the bell.
 */
export async function POST(req: NextRequest) {
  const member = await getApiMember();
  if (!member) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { id?: unknown };
  const id = typeof body.id === "string" && body.id.length <= 64 ? body.id : null;
  const bellCount = await markNotificationsRead(
    { kind: "member", userId: member.user.id, workspaceId: member.workspaceId, access: member.access, since: member.joinedAt },
    id,
  );
  return NextResponse.json({ ok: true, bellCount });
}
