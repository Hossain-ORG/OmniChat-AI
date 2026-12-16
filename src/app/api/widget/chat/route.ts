import { isWorkspaceLive } from "@/lib/account-lifecycle";
import { storedCardLabel } from "@/lib/card-buttons";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { corsJson, corsPreflight } from "@/lib/cors";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { handleInboundMessage } from "@/lib/chat-pipeline";
import { widgetGetSchema, widgetPostSchema } from "@/lib/validations/widget";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type WebChannelLookup =
  | { ok: true; channel: { id: string; workspaceId: string }; logoUrl: string | null }
  | { ok: false; status: number; error: string };

async function getWebChannel(publicKey: string): Promise<WebChannelLookup> {
  const workspace = await prisma.workspace.findUnique({ where: { publicKey }, select: { id: true, status: true, logoUrl: true, deletionRequestedAt: true, deletedAt: true } });
  // Only https logos: the widget runs on merchants' https pages, where http images are blocked.
  const logoUrl = workspace?.logoUrl && /^https:\/\//i.test(workspace.logoUrl) ? workspace.logoUrl : null;
  if (!workspace) return { ok: false, status: 404, error: "Chat is not available for this website" };
  if (!isWorkspaceLive(workspace)) return { ok: false, status: 403, error: "Chat is temporarily unavailable" };

  const existing = await prisma.channel.findFirst({ where: { workspaceId: workspace.id, type: "WEB" } });
  if (existing) {
    return existing.isActive
      ? { ok: true, channel: existing, logoUrl }
      : { ok: false, status: 403, error: "Website chat is disabled for this shop" };
  }
  const created = await prisma.channel.create({ data: { workspaceId: workspace.id, type: "WEB", name: "Website Chat" } });
  return { ok: true, channel: created, logoUrl };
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

/** Cards / photos / quick-reply buttons for the widget, from a reply or a stored message's metadata. */
function widgetExtras(meta: unknown) {
  const m = (meta && typeof meta === "object" ? meta : {}) as {
    productCards?: Array<{ id?: unknown; title?: unknown; priceText?: unknown; stock?: unknown; imageUrl?: unknown; kind?: unknown; duration?: unknown; productUrl?: unknown; actionLabel?: unknown }>;
    imageUrls?: unknown;
    audioUrls?: unknown;
    quickReplies?: unknown;
  };
  const https = (u: unknown) => (typeof u === "string" && /^https:\/\//i.test(u) ? u : null);
  const pageLink = (u: unknown) => (typeof u === "string" && /^https?:\/\/\S+$/i.test(u) ? u.slice(0, 1000) : null);
  const cards = (Array.isArray(m.productCards) ? m.productCards : []).slice(0, 10).flatMap((c) =>
    typeof c?.title === "string"
      ? [
          {
            title: c.title.slice(0, 120),
            priceText: typeof c.priceText === "string" ? c.priceText.slice(0, 60) : "",
            imageUrl: https(c.imageUrl),
            kind: c.kind === "SERVICE" ? "SERVICE" : "PRODUCT",
            inStock: c.kind === "SERVICE" || (typeof c.stock === "number" ? c.stock > 0 : true),
            duration: typeof c.duration === "string" ? c.duration.slice(0, 60) : null,
            url: pageLink(c.productUrl),
            /** Main button text; null = hidden by the merchant. */
            action: storedCardLabel(c.kind === "SERVICE" ? "SERVICE" : "PRODUCT", c.actionLabel),
          },
        ]
      : [],
  );
  const images = (Array.isArray(m.imageUrls) ? m.imageUrls : []).map(https).filter((u): u is string => Boolean(u)).slice(0, 6);
  const audios = (Array.isArray(m.audioUrls) ? m.audioUrls : []).map(https).filter((u): u is string => Boolean(u)).slice(0, 2);
  const quickReplies = (Array.isArray(m.quickReplies) ? m.quickReplies : [])
    .filter((q): q is string => typeof q === "string" && q.trim().length > 0)
    .map((q) => q.slice(0, 20))
    .slice(0, 5);
  return {
    ...(cards.length ? { cards } : {}),
    ...(images.length ? { images } : {}),
    ...(audios.length ? { audios } : {}),
    ...(quickReplies.length ? { quickReplies } : {}),
  };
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

  // Each AI reply spends the merchant's credits, so cap per visitor, per IP (a visitorId is free to
  // rotate) and per workspace (a ceiling on how fast any abuse can drain a shop's balance).
  const ip = clientIp(req.headers);
  const limits = await Promise.all([
    rateLimit(`widget:${workspacePublicKey}:${visitorId}`, 12, 60_000),
    rateLimit(`widget-ip:${workspacePublicKey}:${ip}`, 30, 60_000),
    rateLimit(`widget-ws:${workspacePublicKey}`, 300, 60_000),
    // A real shopper never sends 150 messages a day from one IP; this stops one person slowly draining the balance.
    rateLimit(`widget-ip-day:${workspacePublicKey}:${ip}`, 150, 24 * 60 * 60_000),
  ]);
  const blocked = limits.find((l) => !l.allowed);
  if (blocked) {
    return corsJson(
      { error: `Too many messages. Please wait ${blocked.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(blocked.retryAfterSeconds) } },
    );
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
      ? {
          id: result.reply.id,
          role: "AI",
          content: result.reply.content,
          createdAt: result.reply.createdAt.toISOString(),
          ...widgetExtras(result.reply),
        }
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

  // Polling is read-only and frequent (every 4s), so a per-process counter is enough here.
  const limit = await rateLimit(`widget-poll:${key}:${visitorId}`, 60, 60_000, { local: true });
  if (!limit.allowed) return corsJson({ messages: [] }, { status: 429 });

  const lookup = await getWebChannel(key);
  if (!lookup.ok) return corsJson({ error: lookup.error }, { status: lookup.status });

  const conversation = await prisma.conversation.findUnique({
    where: { channelId_externalUserId: { channelId: lookup.channel.id, externalUserId: visitorId } },
    select: { id: true, humanTakeover: true },
  });
  const shop = { logoUrl: lookup.logoUrl };
  if (!conversation) return corsJson({ shop, messages: [], hasMore: false, humanTakeover: false });

  const rows = await prisma.message.findMany({
    where: {
      conversationId: conversation.id,
      role: { in: ["CUSTOMER", "AI", "AGENT"] },
      ...(since ? { createdAt: { gt: new Date(since) } } : {}),
      ...(before && !since ? { createdAt: { lt: new Date(before) } } : {}),
    },
    orderBy: { createdAt: since ? "asc" : "desc" },
    take: since ? pageSize : pageSize + 1,
    select: { id: true, role: true, content: true, createdAt: true, metadata: true },
  });
  const hasMore = !since && rows.length > pageSize;
  const messages = hasMore ? rows.slice(0, pageSize) : rows;
  if (!since) messages.reverse();

  return corsJson({
    shop,
    humanTakeover: conversation.humanTakeover,
    hasMore,
    messages: messages.map(({ metadata, ...m }) => ({
      ...m,
      createdAt: m.createdAt.toISOString(),
      // Customer messages carry their own uploaded images in metadata; only replies get extras.
      ...(m.role === "CUSTOMER" ? {} : widgetExtras(metadata)),
    })),
  });
}
