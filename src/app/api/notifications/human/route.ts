import { NextResponse } from "next/server";
import { getActiveWorkspaceIdForUser, getCurrentUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Returns unread counts and recent conversations requiring human attention (human takeover / AI handoff). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaceId = await getActiveWorkspaceIdForUser(user.id);
  if (!workspaceId) {
    return NextResponse.json({
      totalUnread: 0,
      humanUnreadCount: 0,
      unseenOrders: 0,
      unrepliedComments: 0,
      unreadAnnouncements: 0,
      latestAnnouncement: null,
      alerts: [],
    });
  }

  const now = new Date();
  const baseWhere = {
    workspaceId,
    NOT: { externalUserId: { startsWith: "sandbox_" } },
    unreadCount: { gt: 0 },
  };

  const [totalUnread, humanConversations, unseenOrders, unseenBookings, unrepliedComments, unreadAnnouncements, latestAnnouncement] = await Promise.all([
    prisma.conversation.count({ where: baseWhere }),
    prisma.conversation.findMany({
      where: {
        ...baseWhere,
        OR: [{ humanTakeover: true }, { aiPausedUntil: { gt: now } }],
      },
      orderBy: { lastMessageAt: "desc" },
      take: 10,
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
    prisma.order.count({ where: { workspaceId, source: "AI", seenByHuman: false } }),
    prisma.booking.count({ where: { workspaceId, source: "AI", seenByHuman: false } }),
    prisma.comment.count({ where: { workspaceId, status: { not: "REPLIED" }, seenByHuman: false } }),
    prisma.announcement.count({ where: { isPublished: true, reads: { none: { workspaceId } } } }),
    prisma.announcement.findFirst({
      where: { isPublished: true, reads: { none: { workspaceId } } },
      orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
      select: { id: true, title: true, description: true, category: true, publishedAt: true },
    }),
  ]);

  const humanUnreadCount = humanConversations.length;

  const alerts = humanConversations.map((c) => {
    const latest = c.messages[0];
    return {
      id: c.id,
      customerName: c.customerName ?? `Visitor ${c.externalUserId.slice(-5)}`,
      channelType: c.channel.type,
      unreadCount: c.unreadCount,
      takeoverReason: c.takeoverReason,
      preview: latest?.content ?? "",
      eventKey: `${c.id}:${latest?.id ?? c.lastMessageAt.toISOString()}`,
      lastMessageAt: c.lastMessageAt.toISOString(),
    };
  });

  return NextResponse.json({
    workspaceId,
    pusher: env.pusherEnabled ? { key: env.pusherKey!, cluster: env.pusherCluster! } : null,
    vapidPublicKey: env.vapidPublicKey ?? null,
    totalUnread,
    humanUnreadCount,
    unseenOrders,
    unseenBookings,
    unrepliedComments,
    unreadAnnouncements,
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

/** Marks all unread conversations in the active workspace as read. */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaceId = await getActiveWorkspaceIdForUser(user.id);
  if (!workspaceId) {
    return NextResponse.json({ ok: true });
  }

  await prisma.conversation.updateMany({
    where: { workspaceId, unreadCount: { gt: 0 } },
    data: { unreadCount: 0 },
  });

  return NextResponse.json({ ok: true, totalUnread: 0, humanUnreadCount: 0, alerts: [] });
}
