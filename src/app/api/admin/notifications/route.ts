import { NextResponse } from "next/server";
import { getSuperAdminOrNull } from "@/lib/auth";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getSuperAdminOrNull();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [pendingTopups, recentPending, pendingSupport, supportThreads] = await Promise.all([
    prisma.creditTopupRequest.count({ where: { status: "PENDING" } }),
    prisma.creditTopupRequest.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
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
      where: { unreadByAdmin: { gt: 0 } },
      orderBy: { lastMessageAt: "desc" },
      take: 10,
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
  ]);

  return NextResponse.json({
    pusher: env.pusherEnabled ? { key: env.pusherKey!, cluster: env.pusherCluster! } : null,
    pendingTopups,
    pendingSupport,
    alerts: recentPending.map((r) => ({
      id: r.id,
      workspaceName: r.workspace.name,
      requesterName: r.user.name,
      packageName: r.packageName,
      amountBdt: r.amountBdt,
      credits: r.credits,
      transactionId: r.transactionId,
      createdAt: r.createdAt.toISOString(),
    })),
    supportAlerts: supportThreads.map((s) => ({
      id: s.id,
      workspaceName: s.workspace.name,
      userName: s.user.name,
      reason: s.handoverReason ?? s.messages[0]?.content ?? "Needs admin reply",
      unreadByAdmin: s.unreadByAdmin,
      lastMessageAt: s.lastMessageAt.toISOString(),
    })),
  });
}
