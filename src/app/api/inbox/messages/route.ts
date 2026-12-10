import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getActiveWorkspaceIdForUser, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  conversationId: z.string().min(1),
  before: z.string().datetime(),
  limit: z.coerce.number().int().min(5).max(50).default(20),
});

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const workspaceId = await getActiveWorkspaceIdForUser(user.id);
  if (!workspaceId) return NextResponse.json({ error: "No active workspace" }, { status: 403 });

  const parsed = querySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Invalid query" }, { status: 400 });

  const { conversationId, before, limit } = parsed.data;
  const conv = await prisma.conversation.findFirst({
    where: { id: conversationId, workspaceId },
    select: { id: true },
  });
  if (!conv) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });

  const rows = await prisma.message.findMany({
    where: { conversationId, createdAt: { lt: new Date(before) } },
    orderBy: { createdAt: "desc" },
    take: limit + 1,
  });

  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit).reverse().map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    metadata: m.metadata,
    createdAt: m.createdAt.toISOString(),
    createdAtText: formatDateTime(m.createdAt),
  }));

  return NextResponse.json({ messages: page, hasMore });
}
