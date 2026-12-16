import { NextResponse, type NextRequest } from "next/server";
import { getSuperAdminOrNull } from "@/lib/auth";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { maybeRunRenewalReminders, upcomingRenewals } from "@/lib/finance";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const admin = await getSuperAdminOrNull();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const offset = Math.max(0, Number.parseInt(req.nextUrl.searchParams.get("offset") ?? "0", 10) || 0);
  const limit = Math.min(20, Math.max(1, Number.parseInt(req.nextUrl.searchParams.get("limit") ?? "8", 10) || 8));
  const fetchTake = offset + limit + 1;

  // Renewal alerts also go out from here, so they work without the cron job too.
  maybeRunRenewalReminders();

  const [pendingTopups, recentTopups, pendingSupport, supportThreads, renewals] = await Promise.all([
    prisma.creditTopupRequest.count({ where: { status: "PENDING" } }),
    prisma.creditTopupRequest.findMany({
      orderBy: { createdAt: "desc" },
      take: fetchTake,
      select: {
        id: true,
        status: true,
        packageName: true,
        amountBdt: true,
        credits: true,
        transactionId: true,
        createdAt: true,
        workspace: { select: { name: true } },
        user: { select: { name: true } },
      },
    }),
    prisma.supportThread.count({ where: { unreadByAdmin: { gt: 0 } } }),
    prisma.supportThread.findMany({
      orderBy: { lastMessageAt: "desc" },
      take: fetchTake,
      select: {
        id: true,
        handoverReason: true,
        unreadByAdmin: true,
        lastMessageAt: true,
        workspace: { select: { name: true } },
        user: { select: { name: true } },
        messages: {
          where: { role: "USER" },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { content: true },
        },
      },
    }),
    // Due within 7 days or already overdue; pinned to the top of the first page.
    offset === 0 ? upcomingRenewals({ withinDays: 7, take: 10 }) : Promise.resolve([]),
  ]);

  const topupItems = recentTopups.map((r) => ({
    kind: "topup" as const,
    id: `top-${r.id}`,
    rawId: r.id,
    href: "/admin/topups",
    workspaceName: r.workspace.name,
    requesterName: r.user.name,
    packageName: r.packageName,
    amountBdt: r.amountBdt,
    credits: r.credits,
    transactionId: r.transactionId,
    status: r.status,
    unread: r.status === "PENDING",
    sortAt: r.createdAt.toISOString(),
  }));

  const supportItems = supportThreads.map((s) => ({
    kind: "support" as const,
    id: `sup-${s.id}`,
    rawId: s.id,
    href: `/admin/support?t=${s.id}`,
    workspaceName: s.workspace.name,
    userName: s.user.name,
    reason: s.handoverReason ?? s.messages[0]?.content ?? "Needs admin reply",
    unreadByAdmin: s.unreadByAdmin,
    unread: s.unreadByAdmin > 0,
    sortAt: s.lastMessageAt.toISOString(),
  }));

  const merged = [...topupItems, ...supportItems].sort(
    (a, b) => new Date(b.sortAt).getTime() - new Date(a.sortAt).getTime(),
  );
  const renewalItems = renewals.map((r) => ({
    kind: "renewal" as const,
    id: `ren-${r.id}`,
    rawId: r.id,
    href: "/admin/finance",
    title: r.title,
    amountBdt: r.amountBdt,
    renewsAt: r.renewsAt,
    daysLeft: r.daysLeft,
    unread: true,
    sortAt: r.renewsAt,
  }));
  // `offset` counts top-ups and support items only; renewals are extra on the first page.
  const items = [...renewalItems, ...merged.slice(offset, offset + limit)];
  const hasMore = merged.length > offset + limit;

  return NextResponse.json({
    pusher: env.pusherEnabled ? { key: env.pusherKey!, cluster: env.pusherCluster! } : null,
    pendingTopups,
    pendingSupport,
    pendingRenewals: renewalItems.length,
    bellCount: pendingTopups + pendingSupport + renewalItems.length,
    hasMore,
    items,
  });
}

export async function POST() {
  const admin = await getSuperAdminOrNull();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await prisma.supportThread.updateMany({
    where: { unreadByAdmin: { gt: 0 } },
    data: { unreadByAdmin: 0 },
  });

  return NextResponse.json({ ok: true, pendingSupport: 0 });
}
