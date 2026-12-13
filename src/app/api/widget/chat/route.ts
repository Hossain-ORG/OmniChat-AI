import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { corsJson, corsPreflight } from "@/lib/cors";
import { rateLimit } from "@/lib/rate-limit";
import { handleInboundMessage } from "@/lib/chat-pipeline";
import { widgetGetSchema, widgetPostSchema } from "@/lib/validations/widget";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type WebChannelLookup =
  | { ok: true; channel: { id: string; workspaceId: string } }
  | { ok: false; status: number; error: string };

async function getWebChannel(publicKey: string): Promise<WebChannelLookup> {
  const workspace = await prisma.workspace.findUnique({ where: { publicKey }, select: { id: true, status: true } });
  if (!workspace) return { ok: false, status: 404, error: "Chat is not available for this website" };
  if (workspace.status === "SUSPENDED") return { ok: false, status: 403, error: "Chat is temporarily unavailable" };

  const existing = await prisma.channel.findFirst({ where: { workspaceId: workspace.id, type: "WEB" } });
  if (existing) {
    return existing.isActive
      ? { ok: true, channel: existing }
      : { ok: false, status: 403, error: "Website chat is disabled for this shop" };
  }
  const created = await prisma.channel.create({ data: { workspaceId: workspace.id, type: "WEB", name: "Website Chat" } });
  return { ok: true, channel: created };
}

function validationError(issues: { path: (string | number)[]; message: string }[]) {
  const issue = issues[0];
  return corsJson(
    {
      error: issue ? `${issue.path.join(".") || "body"}: ${issue.message}` : "Invalid request",
      fieldErrors: Object.fromEntries(issues.map((i) => [i.path.join(".") || "body", i.message])),
    },
    { status: 400 },
  );
}

export function OPTIONS() {
  return corsPreflight();
}

/** Send a visitor message and receive the AI reply. */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return corsJson({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = widgetPostSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { workspacePublicKey, visitorId, message, visitorName, pageUrl, pageTitle, pageProductId } = parsed.data;

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const limit = rateLimit(`widget:${workspacePublicKey}:${visitorId}:${ip}`, 12, 60_000);
  if (!limit.allowed) {
    return corsJson({ error: `Too many messages. Please wait ${limit.retryAfterSeconds}s.` }, { status: 429 });
  }

  const lookup = await getWebChannel(workspacePublicKey);
  if (!lookup.ok) return corsJson({ error: lookup.error }, { status: lookup.status });

  const isSandbox = visitorId.startsWith("sandbox_");
  const result = await handleInboundMessage({
    workspaceId: lookup.channel.workspaceId,
    channelId: lookup.channel.id,
    channelType: "WEB",
    externalUserId: visitorId,
    text: message,
    customerName: visitorName ?? null,
    pageUrl,
    pageTitle,
    pageProductId,
    isSandbox,
    creditNote: isSandbox ? "AI test chat (Sandbox)" : "AI reply",
  });

  return corsJson({
    status: result.status,
    conversationId: result.conversationId,
    humanTakeover: result.humanTakeover,
    orderIds: result.createdOrderIds,
    customerMessage: result.customerMessage
      ? { id: result.customerMessage.id, role: "CUSTOMER", content: result.customerMessage.content, createdAt: result.customerMessage.createdAt.toISOString() }
      : null,
    reply: result.reply
      ? { id: result.reply.id, role: "AI", content: result.reply.content, createdAt: result.reply.createdAt.toISOString() }
      : null,
  });
}

/** Fetch conversation history / poll for new messages (e.g. human agent replies). */
export async function GET(req: NextRequest) {
  const parsed = widgetGetSchema.safeParse({
    key: req.nextUrl.searchParams.get("key") ?? undefined,
    visitorId: req.nextUrl.searchParams.get("visitorId") ?? undefined,
    since: req.nextUrl.searchParams.get("since") ?? undefined,
    before: req.nextUrl.searchParams.get("before") ?? undefined,
    limit: req.nextUrl.searchParams.get("limit") ?? undefined,
  });
  if (!parsed.success) return validationError(parsed.error.issues);
  const { key, visitorId, since, before, limit: rawLimit } = parsed.data;
  const pageSize = rawLimit ?? 50;

  const limit = rateLimit(`widget-poll:${key}:${visitorId}`, 60, 60_000);
  if (!limit.allowed) return corsJson({ messages: [] }, { status: 429 });

  const lookup = await getWebChannel(key);
  if (!lookup.ok) return corsJson({ error: lookup.error }, { status: lookup.status });

  const conversation = await prisma.conversation.findUnique({
    where: { channelId_externalUserId: { channelId: lookup.channel.id, externalUserId: visitorId } },
    select: { id: true, humanTakeover: true },
  });
  if (!conversation) return corsJson({ messages: [], hasMore: false, humanTakeover: false });

  const rows = await prisma.message.findMany({
    where: {
      conversationId: conversation.id,
      role: { in: ["CUSTOMER", "AI", "AGENT"] },
      ...(since ? { createdAt: { gt: new Date(since) } } : {}),
      ...(before && !since ? { createdAt: { lt: new Date(before) } } : {}),
    },
    orderBy: { createdAt: since ? "asc" : "desc" },
    take: since ? pageSize : pageSize + 1,
    select: { id: true, role: true, content: true, createdAt: true },
  });
  const hasMore = !since && rows.length > pageSize;
  const messages = hasMore ? rows.slice(0, pageSize) : rows;
  if (!since) messages.reverse();

  return corsJson({
    humanTakeover: conversation.humanTakeover,
    hasMore,
    messages: messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
  });
}
