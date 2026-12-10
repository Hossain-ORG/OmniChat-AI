import Link from "next/link";
import { MessageCircle } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { cn, formatNumber, initials, timeAgo, truncate } from "@/lib/utils";
import { adminConversationFilterSchema } from "@/lib/validations/admin";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { AutoRefresh } from "@/components/shared/auto-refresh";
import { ChannelBadge } from "@/components/shared/status-badges";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Live conversations" };
const PAGE_SIZE = 10;
const LIVE_WINDOW_MS = 15 * 60 * 1000;

export default async function AdminConversationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireSuperAdmin();
  const filters = adminConversationFilterSchema.parse(await searchParams);

  const where: Prisma.ConversationWhereInput = {
    ...(filters.channel ? { channel: { type: filters.channel } } : {}),
    ...(filters.workspace ? { workspaceId: filters.workspace } : {}),
    ...(filters.takeover ? { humanTakeover: filters.takeover === "HUMAN" } : {}),
  };

  const [conversations, total, live, workspaces] = await Promise.all([
    prisma.conversation.findMany({
      where,
      orderBy: { lastMessageAt: "desc" },
      take: PAGE_SIZE,
      skip: (filters.page - 1) * PAGE_SIZE,
      include: {
        workspace: { select: { id: true, name: true } },
        channel: { select: { type: true } },
        messages: { orderBy: { createdAt: "desc" }, take: 2, where: { role: { not: "SYSTEM" } } },
        _count: { select: { messages: true, orders: true } },
      },
    }),
    prisma.conversation.count({ where }),
    prisma.conversation.count({ where: { ...where, lastMessageAt: { gte: new Date(Date.now() - LIVE_WINDOW_MS) } } }),
    prisma.workspace.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" }, take: 200 }),
  ]);

  return (
    <div className="animate-fade-up">
      <AutoRefresh intervalMs={8000} />
      <PageHeader
        eyebrow="Super Admin"
        title="Live conversations"
        description={
          <span className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            {formatNumber(live)} active in the last 15 minutes · {formatNumber(total)} total
          </span>
        }
      />
      <UrlFilters
        filters={[
          { key: "workspace", label: "Workspaces", options: workspaces.map((w) => ({ value: w.id, label: w.name })) },
          { key: "channel", label: "Channels", options: [{ value: "MESSENGER", label: "Messenger" }, { value: "INSTAGRAM", label: "Instagram" }] },
          { key: "takeover", label: "Handlers", options: [{ value: "AI", label: "AI handling" }, { value: "HUMAN", label: "Human takeover" }] },
        ]}
      />
      {conversations.length === 0 ? (
        <EmptyState icon={<MessageCircle />} title="No conversations match these filters" />
      ) : (
        <Card className="divide-y overflow-hidden">
          {conversations.map((c) => {
            const name = c.customerName ?? `Visitor ${c.externalUserId.slice(-5)}`;
            const isLive = Date.now() - c.lastMessageAt.getTime() < LIVE_WINDOW_MS;
            return (
              <div key={c.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start">
                <Avatar className="h-9 w-9">
                  <AvatarFallback>{initials(name)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{name}</span>
                    <Link href={`/admin/workspaces/${c.workspace.id}`}>
                      <Badge variant="outline" className="hover:bg-white/[0.03]">{c.workspace.name}</Badge>
                    </Link>
                    <ChannelBadge type={c.channel.type} />
                    {c.humanTakeover ? <Badge variant="warning">Human</Badge> : <Badge variant="brand">AI</Badge>}
                    {isLive && <Badge variant="success">Live</Badge>}
                  </div>
                  <div className="mt-2 space-y-1">
                    {[...c.messages].reverse().map((m) => (
                      <p key={m.id} className={cn("truncate text-sm", m.role === "CUSTOMER" ? "text-slate-200" : "text-muted-foreground")}>
                        <span className="font-medium">{m.role === "CUSTOMER" ? "Customer" : m.role === "AI" ? "AI" : "Agent"}:</span> {truncate(m.content, 140)}
                      </p>
                    ))}
                  </div>
                </div>
                <div className="shrink-0 text-right text-xs text-muted-foreground">
                  <p>{timeAgo(c.lastMessageAt)}</p>
                  <p>
                    {formatNumber(c._count.messages)} msgs · {formatNumber(c._count.orders)} orders
                  </p>
                </div>
              </div>
            );
          })}
          <Pagination page={filters.page} pageSize={PAGE_SIZE} total={total} basePath="/admin/conversations" params={{ workspace: filters.workspace, channel: filters.channel, takeover: filters.takeover }} />
        </Card>
      )}
    </div>
  );
}
