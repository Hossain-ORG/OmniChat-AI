import { NextResponse, type NextRequest } from "next/server";
import { getSuperAdminOrNull } from "@/lib/auth";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { getLang } from "@/lib/i18n-server";
import { maybeRunRenewalReminders } from "@/lib/finance";
import { countUnread, listNotifications, markNotificationsRead } from "@/lib/notification-store";

export const dynamic = "force-dynamic";

/** Sidebar counts (pending top-ups / support) plus the bell: stored admin notifications. */
export async function GET(req: NextRequest) {
  const admin = await getSuperAdminOrNull();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const offset = Math.max(0, Number.parseInt(req.nextUrl.searchParams.get("offset") ?? "0", 10) || 0);
  const limit = Math.min(20, Math.max(1, Number.parseInt(req.nextUrl.searchParams.get("limit") ?? "8", 10) || 8));

  // Renewal alerts also go out from here, so they work without the cron job too.
  maybeRunRenewalReminders();

  const viewer = { kind: "admin" as const, userId: admin.id };
  const bn = (await getLang()) === "bn";
  const [pendingTopups, pendingSupport, bellCount, page] = await Promise.all([
    prisma.creditTopupRequest.count({ where: { status: "PENDING" } }),
    prisma.supportThread.count({ where: { unreadByAdmin: { gt: 0 } } }),
    countUnread(viewer),
    listNotifications(viewer, { offset, limit, bn }),
  ]);

  return NextResponse.json({
    pusher: env.pusherEnabled ? { key: env.pusherKey!, cluster: env.pusherCluster! } : null,
    pendingTopups,
    pendingSupport,
    bellCount,
    hasMore: page.total > offset + limit,
    items: page.items,
  });
}

/** Marks one notification (`{ id }`) or all of them as read for this admin. */
export async function POST(req: NextRequest) {
  const admin = await getSuperAdminOrNull();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { id?: unknown };
  const id = typeof body.id === "string" && body.id.length <= 64 ? body.id : null;
  const bellCount = await markNotificationsRead({ kind: "admin", userId: admin.id }, id);
  return NextResponse.json({ ok: true, bellCount });
}
