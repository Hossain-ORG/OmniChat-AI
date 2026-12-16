import { NextResponse, after } from "next/server";
import { z } from "zod";
import { requireWorkspace } from "@/lib/auth";
import { env } from "@/lib/env";
import { sendAdminAlertNotification } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { runSupportAi } from "@/lib/support-ai";

export const dynamic = "force-dynamic";

const sendSchema = z.object({
  text: z.string().trim().min(1).max(2000),
});

export async function GET(req: Request) {
  const { workspace } = await requireWorkspace();
  const { searchParams } = new URL(req.url);
  const markRead = searchParams.get("markRead") === "1";

  const thread = await prisma.supportThread.findUnique({
    where: { workspaceId: workspace.id },
    include: {
      messages: {
        orderBy: { createdAt: "asc" },
        take: 100,
      },
    },
  });

  let unreadByUser = thread?.unreadByUser ?? 0;
  if (thread && markRead && unreadByUser > 0) {
    await prisma.supportThread.update({
      where: { id: thread.id },
      data: { unreadByUser: 0 },
    });
    unreadByUser = 0;
  }

  return NextResponse.json({
    workspaceId: workspace.id,
    pusher: env.pusherEnabled ? { key: env.pusherKey!, cluster: env.pusherCluster! } : null,
    needsAdmin: thread?.needsAdmin ?? false,
    unreadByUser,
    messages: (thread?.messages ?? []).map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      createdAt: m.createdAt.toISOString(),
    })),
  });
}

export async function POST(req: Request) {
  const { workspace, user } = await requireWorkspace();
  const body = await req.json().catch(() => null);
  const parsed = sendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid message" }, { status: 400 });
  }

  // Support AI is free for merchants, so cap it to stop someone burning platform AI budget.
  const [perMinute, perDay] = await Promise.all([
    rateLimit(`support:${workspace.id}`, 8, 60_000),
    rateLimit(`support-day:${workspace.id}`, 100, 24 * 60 * 60_000),
  ]);
  if (!perMinute.allowed || !perDay.allowed) {
    return NextResponse.json(
      { error: "Too many messages. Please wait a little and try again." },
      { status: 429 },
    );
  }

  const text = parsed.data.text;

  const thread = await prisma.supportThread.upsert({
    where: { workspaceId: workspace.id },
    create: {
      workspaceId: workspace.id,
      userId: user.id,
      lastMessageAt: new Date(),
    },
    update: {
      userId: user.id,
      lastMessageAt: new Date(),
    },
  });

  await prisma.supportMessage.create({
    data: {
      threadId: thread.id,
      role: "USER",
      content: text,
      senderId: user.id,
    },
  });

  if (thread.needsAdmin) {
    await prisma.supportThread.update({
      where: { id: thread.id },
      data: {
        unreadByAdmin: { increment: 1 },
        lastMessageAt: new Date(),
      },
    });
    after(() => sendAdminAlertNotification({ type: "support", workspaceName: workspace.name, threadId: thread.id, preview: text }));
  } else {
    try {
      const aiRes = await runSupportAi({
        threadId: thread.id,
        workspaceName: workspace.name,
        userName: user.name,
      });

      await prisma.supportMessage.create({
        data: {
          threadId: thread.id,
          role: "AI",
          content: aiRes.reply,
        },
      });

      if (aiRes.handover) {
        await prisma.supportMessage.create({
          data: {
            threadId: thread.id,
            role: "SYSTEM",
            content: `Handed over to Super Admin${aiRes.handoverReason ? `: ${aiRes.handoverReason}` : ""}`,
          },
        });
        await prisma.supportThread.update({
          where: { id: thread.id },
          data: {
            needsAdmin: true,
            handoverReason: aiRes.handoverReason ?? "Merchant requested admin help",
            unreadByAdmin: { increment: 1 },
            unreadByUser: { increment: 1 },
            lastMessageAt: new Date(),
          },
        });
        after(() => sendAdminAlertNotification({ type: "support", workspaceName: workspace.name, threadId: thread.id, preview: text }));
      } else {
        await prisma.supportThread.update({
          where: { id: thread.id },
          data: {
            unreadByUser: { increment: 1 },
            lastMessageAt: new Date(),
          },
        });
      }
    } catch {
      await prisma.supportMessage.create({
        data: {
          threadId: thread.id,
          role: "SYSTEM",
          content: "Handed over to Super Admin (AI unavailable)",
        },
      });
      await prisma.supportThread.update({
        where: { id: thread.id },
        data: {
          needsAdmin: true,
          handoverReason: "AI unavailable",
          unreadByAdmin: { increment: 1 },
          lastMessageAt: new Date(),
        },
      });
    }
  }

  const updated = await prisma.supportThread.findUniqueOrThrow({
    where: { id: thread.id },
    include: {
      messages: {
        orderBy: { createdAt: "asc" },
        take: 100,
      },
    },
  });

  return NextResponse.json({
    needsAdmin: updated.needsAdmin,
    unreadByUser: updated.unreadByUser,
    messages: updated.messages.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      createdAt: m.createdAt.toISOString(),
    })),
  });
}
