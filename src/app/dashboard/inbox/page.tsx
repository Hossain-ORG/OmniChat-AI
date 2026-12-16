import Link from "next/link";
import { ArrowLeft, MapPin, MessagesSquare, Phone } from "lucide-react";
import type { ChannelType, Prisma } from "@prisma/client";
import { requireModule } from "@/lib/auth";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { fetchMetaUserProfile, isMetaCdnUrlExpired } from "@/lib/meta";
import { cn, formatDateTime, formatMoney, formatNumber, formatOrderCode, initials, timeAgo, truncate } from "@/lib/utils";
import { merchantInboxFilterSchema } from "@/lib/validations/admin";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { AutoRefresh } from "@/components/shared/auto-refresh";
import { UrlFilters } from "@/components/shared/url-filters";
import { CHANNEL_LABEL, ChannelBadge, OrderStatusBadge } from "@/components/shared/status-badges";
import { ReplyBox } from "@/components/merchant/reply-box";
import { TakeoverSwitch } from "@/components/merchant/takeover-switch";
import { AssignChatSelect } from "@/components/team/assign-chat-select";
import { canEditModule } from "@/lib/permissions";
import { OrderStatusSelect } from "@/components/merchant/order-status-select";
import { InboxOptimisticProvider } from "@/components/merchant/inbox-optimistic-context";
import { InboxThread } from "@/components/merchant/inbox-thread";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Inbox", "ইনবক্স");

const AVATAR_TONE: Record<ChannelType, string> = {
  MESSENGER: "bg-sky-500/20 text-sky-300",
  INSTAGRAM: "bg-fuchsia-500/20 text-fuchsia-300",
  WEB: "bg-brand-500/20 text-brand-200",
  OTHERS: "bg-slate-500/20 text-slate-300",
};

const INITIAL_THREAD_LIMIT = 20;

export default async function InboxPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ workspace, user, access }, { lang }] = await Promise.all([requireModule("inbox"), getI18n()]);
  const canReply = canEditModule(access, "inbox");
  const canEditOrders = canEditModule(access, "orders");
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const { c, q, channel: channelFilter, state: stateFilter, assigned: assignedFilter } = merchantInboxFilterSchema.parse(await searchParams);
  // Team members who can take chats (owner + moderators with the inbox module).
  const inboxMembers = (
    await prisma.membership.findMany({
      where: { workspaceId: workspace.id },
      orderBy: { createdAt: "asc" },
      select: { role: true, permissions: true, user: { select: { id: true, name: true } } },
    })
  )
    .filter((m) => canEditModule(m, "inbox"))
    .map((m) => m.user);
  const hasTeam = inboxMembers.length > 1;

  const now = new Date();
  const notSandbox: Prisma.ConversationWhereInput = { NOT: { externalUserId: { startsWith: "sandbox_" } } };
  const channelWhere: Prisma.ConversationWhereInput = channelFilter
    ? { channel: { type: channelFilter }, ...notSandbox }
    : notSandbox;
  const where: Prisma.ConversationWhereInput = {
    workspaceId: workspace.id,
    ...channelWhere,
    ...(assignedFilter === "ME" ? { assignedToId: user.id } : assignedFilter === "NONE" ? { assignedToId: null } : {}),
    ...(stateFilter === "UNREAD"
      ? { unreadCount: { gt: 0 } }
      : stateFilter === "HUMAN"
        ? { OR: [{ humanTakeover: true }, { aiPausedUntil: { gt: now } }] }
        : stateFilter === "AI"
          ? { humanTakeover: false, OR: [{ aiPausedUntil: null }, { aiPausedUntil: { lte: now } }] }
          : {}),
    ...(q
      ? {
          OR: [
            { customerName: { contains: q, mode: "insensitive" } },
            { externalUserId: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [
    conversations,
    totalChats,
    messengerCount,
    instagramCount,
    webCount,
    stateTotalCount,
    unreadChats,
    humanChats,
  ] = await Promise.all([
    prisma.conversation.findMany({
      where,
      orderBy: { lastMessageAt: "desc" },
      take: 100,
      include: {
        channel: { select: { type: true, name: true, accessToken: true, externalId: true } },
        messages: { where: { role: { not: "SYSTEM" } }, orderBy: { createdAt: "desc" }, take: 1 },
        assignedTo: { select: { id: true, name: true } },
      },
    }),
    prisma.conversation.count({ where: { workspaceId: workspace.id, ...notSandbox } }),
    prisma.conversation.count({ where: { workspaceId: workspace.id, channel: { type: "MESSENGER" } } }),
    prisma.conversation.count({ where: { workspaceId: workspace.id, channel: { type: "INSTAGRAM" } } }),
    prisma.conversation.count({
      where: { workspaceId: workspace.id, channel: { type: "WEB" }, ...notSandbox },
    }),
    prisma.conversation.count({ where: { workspaceId: workspace.id, ...channelWhere } }),
    prisma.conversation.count({ where: { workspaceId: workspace.id, ...channelWhere, unreadCount: { gt: 0 } } }),
    prisma.conversation.count({
      where: { workspaceId: workspace.id, ...channelWhere, OR: [{ humanTakeover: true }, { aiPausedUntil: { gt: now } }] },
    }),
  ]);
  const aiChats = Math.max(0, stateTotalCount - humanChats);

  const selectedId = c ?? conversations[0]?.id;
  const selected = selectedId
    ? await prisma.conversation.findFirst({
        where: { id: selectedId, workspaceId: workspace.id, ...notSandbox },
        include: { channel: true, orders: { orderBy: { createdAt: "desc" }, include: { items: true } } },
      })
    : null;
  const hasExplicitChat = Boolean(c && selected);
  const rawThread = selected
    ? await prisma.message.findMany({
        where: { conversationId: selected.id },
        orderBy: { createdAt: "desc" },
        take: INITIAL_THREAD_LIMIT + 1,
        include: { actor: { select: { name: true } } },
      })
    : [];
  const hasMoreOlder = rawThread.length > INITIAL_THREAD_LIMIT;
  const thread = rawThread
    .slice(0, INITIAL_THREAD_LIMIT)
    .reverse()
    .map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      metadata: m.metadata,
      createdAt: m.createdAt.toISOString(),
      createdAtText: formatDateTime(m.createdAt),
      actorName: m.actorUserId && m.actorUserId !== user.id ? (m.actor?.name ?? null) : null,
    }));

  const needsProfileRefresh = (conv: {
    customerName: string | null;
    customerAvatar: string | null;
    channel: { type: ChannelType; accessToken: string | null };
  }) =>
    (!conv.customerName || isMetaCdnUrlExpired(conv.customerAvatar)) &&
    Boolean(conv.channel.accessToken) &&
    (conv.channel.type === "MESSENGER" || conv.channel.type === "INSTAGRAM");

  const refreshProfile = async (conv: {
    id: string;
    externalUserId: string;
    customerName: string | null;
    customerAvatar: string | null;
    channel: { type: ChannelType; accessToken: string | null; externalId: string | null };
  }) => {
    if (!conv.channel.accessToken || (conv.channel.type !== "MESSENGER" && conv.channel.type !== "INSTAGRAM")) {
      return;
    }
    const profile = await fetchMetaUserProfile({
      channelType: conv.channel.type,
      accessToken: conv.channel.accessToken,
      userId: conv.externalUserId,
      pageId: conv.channel.externalId,
    });
    if (!profile.name && !profile.avatar) return;
    const avatarExpired = isMetaCdnUrlExpired(conv.customerAvatar);
    const shouldUpdateName = Boolean(profile.name && !conv.customerName);
    const shouldUpdateAvatar = Boolean(profile.avatar && avatarExpired);
    if (shouldUpdateName || shouldUpdateAvatar) {
      await prisma.conversation.update({
        where: { id: conv.id },
        data: {
          ...(shouldUpdateName ? { customerName: profile.name } : {}),
          ...(shouldUpdateAvatar ? { customerAvatar: profile.avatar } : {}),
        },
      });
    }
    const nextName = conv.customerName ?? profile.name;
    const nextAvatar = shouldUpdateAvatar ? profile.avatar : conv.customerAvatar;
    conv.customerName = nextName;
    conv.customerAvatar = nextAvatar;
    if (selected && selected.id === conv.id) {
      selected.customerName = nextName;
      selected.customerAvatar = nextAvatar;
    }
    const listItem = conversations.find((cItem) => cItem.id === conv.id);
    if (listItem) {
      listItem.customerName = nextName;
      listItem.customerAvatar = nextAvatar;
    }
  };

  const toRefresh = [
    ...(selected && needsProfileRefresh(selected) ? [selected] : []),
    ...conversations.filter((conv) => conv.id !== selected?.id && needsProfileRefresh(conv)).slice(0, 10),
  ];
  if (toRefresh.length > 0) {
    await Promise.allSettled(toRefresh.map((conv) => refreshProfile(conv)));
  }

  if (selected && selected.unreadCount > 0) {
    await prisma.conversation.update({ where: { id: selected.id }, data: { unreadCount: 0 } });
  }

  const tabHref = (next: { channel?: string; state?: string; assigned?: string | null }) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (next.channel) params.set("channel", next.channel);
    if (next.state) params.set("state", next.state);
    const assigned = next.assigned === undefined ? assignedFilter : next.assigned;
    if (assigned) params.set("assigned", assigned);
    const qs = params.toString();
    return qs ? `/dashboard/inbox?${qs}` : "/dashboard/inbox";
  };

  const channelTabs = [
    { key: undefined, label: bn ? "সব চ্যানেল" : "All", count: totalChats },
    { key: "MESSENGER", label: "Messenger", count: messengerCount },
    { key: "INSTAGRAM", label: "Instagram", count: instagramCount },
    { key: "WEB", label: bn ? "ওয়েবসাইট" : "Website", count: webCount },
  ] as const;

  const stateTabs = [
    { key: undefined, label: bn ? "সব" : "All", count: stateTotalCount },
    { key: "UNREAD", label: bn ? "অপঠিত" : "Unread", count: unreadChats },
    { key: "AI", label: "AI", count: aiChats },
    { key: "HUMAN", label: bn ? "হিউম্যান" : "Human", count: humanChats },
  ] as const;

  const convHref = (id: string) =>
    `/dashboard/inbox?${new URLSearchParams({
      ...(q ? { q } : {}),
      ...(channelFilter ? { channel: channelFilter } : {}),
      ...(stateFilter ? { state: stateFilter } : {}),
      ...(assignedFilter ? { assigned: assignedFilter } : {}),
      c: id,
    })}`;
  const displayName = (conv: { customerName: string | null; externalUserId: string }) =>
    conv.customerName ?? `Visitor ${conv.externalUserId.slice(-5)}`;

  return (
    <div className="animate-fade-up space-y-5">
      {!env.pusherEnabled && <AutoRefresh intervalMs={5000} />}
      {/* On phones an open chat gets the whole screen: the header and filters come back with the back button. */}
      <div className={cn("space-y-5", hasExplicitChat && "max-lg:hidden")}>
      <PageHeader
        eyebrow={bn ? "ইউনিফাইড ইনবক্স" : "Unified inbox"}
        title={bn ? "কনভারসেশন" : "Conversations"}
        description={
          bn
            ? "Messenger, Instagram ও ওয়েবসাইট চ্যাট এক জায়গায় — লাইভ আপডেট হয়।"
            : "Messenger, Instagram and Website chats in one place — updates live."
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-1.5">
          {channelTabs.map((tab) => {
            const active = (channelFilter ?? undefined) === tab.key;
            return (
              <Link
                key={tab.label}
                href={tabHref({ channel: tab.key, state: stateFilter })}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-all sm:px-3",
                  active
                    ? "bg-gradient-to-r from-[#0a7cff] to-[#0b35c8] text-white shadow-sm"
                    : "text-slate-400 hover:bg-white/[0.05] hover:text-white",
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none",
                    active ? "bg-white/20 text-white" : "bg-white/[0.06] text-slate-300",
                  )}
                >
                  {n(tab.count)}
                </span>
              </Link>
            );
          })}
        </div>

        <div className="w-full lg:w-72">
          <UrlFilters
            lang={lang}
            searchKey="q"
            searchPlaceholder={bn ? "কাস্টমারের নাম বা আইডি খুঁজুন…" : "Search customer name or ID…"}
            filters={[]}
            className="mb-0"
          />
        </div>
      </div>
      </div>

      {totalChats === 0 ? (
        <EmptyState
          icon={<MessagesSquare />}
          title={bn ? "এখনো কোনো কনভারসেশন নেই" : "No conversations yet"}
          description={
            bn
              ? "চ্যানেল পেজ থেকে Messenger বা Instagram কানেক্ট করে পেজে মেসেজ দিয়ে AI টেস্ট করুন।"
              : "Connect Messenger or Instagram from Channels, then message your Page to test the AI."
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[290px_1fr] xl:grid-cols-[290px_1fr_290px]">
          <Card
            className={cn(
              "max-h-[calc(100dvh-250px)] flex-col overflow-hidden lg:flex lg:max-h-[calc(100vh-220px)]",
              hasExplicitChat ? "hidden" : "flex",
            )}
          >
            <div className="shrink-0 border-b border-white/[0.08] bg-white/[0.02] p-2">
              {hasTeam && (
                <div className="mb-1.5 flex items-center gap-1">
                  {([
                    { key: null, label: bn ? "সব চ্যাট" : "All chats" },
                    { key: "ME", label: bn ? "আমার" : "Mine" },
                    { key: "NONE", label: bn ? "অ্যাসাইন হয়নি" : "Unassigned" },
                  ] as const).map((t) => (
                    <Link
                      key={t.label}
                      href={tabHref({ channel: channelFilter, state: stateFilter, assigned: t.key })}
                      className={cn(
                        "flex-1 whitespace-nowrap rounded-lg px-2 py-1 text-center text-[11px] font-medium transition-all",
                        (assignedFilter ?? null) === t.key
                          ? "bg-white/[0.1] text-white"
                          : "text-slate-400 hover:bg-white/[0.04] hover:text-white",
                      )}
                    >
                      {t.label}
                    </Link>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between gap-1">
                {stateTabs.map((tab) => {
                  const active = (stateFilter ?? undefined) === tab.key;
                  return (
                    <Link
                      key={tab.label}
                      href={tabHref({ channel: channelFilter, state: tab.key })}
                      className={cn(
                        "inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-[11px] font-medium transition-all",
                        active
                          ? "bg-gradient-to-r from-[#0a7cff] to-[#0b35c8] text-white shadow-sm"
                          : "text-slate-400 hover:bg-white/[0.04] hover:text-white",
                      )}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none",
                          active ? "bg-white/20 text-white" : "bg-white/[0.06] text-slate-300",
                        )}
                      >
                        {n(tab.count)}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
            {conversations.length === 0 ? (
              <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-muted-foreground">
                {bn ? "এই ফিল্টারে কোনো চ্যাট পাওয়া যায়নি।" : "No conversations match this filter."}
              </div>
            ) : (
            <ul className="scrollbar-thin flex-1 divide-y overflow-y-auto">
              {conversations.map((conv) => {
                const last = conv.messages[0];
                const isSelected = selected?.id === conv.id;
                return (
                  <li key={conv.id}>
                    <Link href={convHref(conv.id)} className={cn("flex gap-3 px-4 py-3 transition-colors hover:bg-white/[0.03]", isSelected && "bg-brand-500/10 hover:bg-brand-500/15")}>
                      <Avatar className="h-9 w-9 border border-white/10">
                        <AvatarImage src={conv.customerAvatar ?? undefined} alt={displayName(conv)} />
                        <AvatarFallback className={AVATAR_TONE[conv.channel.type]}>{initials(displayName(conv))}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className={cn("truncate text-sm", conv.unreadCount > 0 ? "font-semibold text-white" : "font-medium")}>{displayName(conv)}</span>
                          <span className="shrink-0 text-[11px] text-muted-foreground">{timeAgo(conv.lastMessageAt)}</span>
                        </div>
                        <p className="mt-0.5 truncate text-sm text-muted-foreground">
                          {last ? `${last.role === "AI" ? "🤖 " : last.role === "AGENT" ? (bn ? "আপনি: " : "You: ") : ""}${truncate(last.content, 70)}` : "—"}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <ChannelBadge type={conv.channel.type} />
                          {conv.humanTakeover && <Badge variant="warning">{bn ? "হিউম্যান" : "Human"}</Badge>}
                          {hasTeam && conv.assignedTo && (
                            <Badge variant="info" className="max-w-[7.5rem] truncate">
                              {conv.assignedTo.id === user.id ? (bn ? "আমার" : "Mine") : conv.assignedTo.name}
                            </Badge>
                          )}
                          {conv.unreadCount > 0 && (
                            <Badge variant="default">
                              {localDigits(conv.unreadCount, lang)} {bn ? "নতুন" : "new"}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
            )}
          </Card>

          {selected ? (
            <Card
              className={cn(
                "h-[calc(100dvh-10rem)] min-h-[380px] flex-col overflow-hidden lg:flex lg:h-[calc(100vh-220px)]",
                hasExplicitChat ? "flex" : "hidden",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b px-3 py-2.5 sm:px-4 sm:py-3">
                <div className="flex min-w-[11rem] flex-1 items-center gap-2.5 sm:gap-3">
                  <Link
                    href={tabHref({ channel: channelFilter, state: stateFilter })}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/[0.08] lg:hidden"
                    aria-label={bn ? "চ্যাট লিস্টে ফিরুন" : "Back to chats"}
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </Link>
                  <Avatar className="h-9 w-9 shrink-0 border border-white/10">
                    <AvatarImage src={selected.customerAvatar ?? undefined} alt={displayName(selected)} />
                    <AvatarFallback className={AVATAR_TONE[selected.channel.type]}>{initials(displayName(selected))}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold leading-tight">{displayName(selected)}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {`${CHANNEL_LABEL[selected.channel.type]} · ${selected.channel.name}`}
                    </p>
                  </div>
                </div>
                {hasTeam && canReply && (
                  <AssignChatSelect
                    conversationId={selected.id}
                    assigneeId={selected.assignedToId}
                    members={inboxMembers}
                    currentUserId={user.id}
                    lang={lang}
                  />
                )}
                <TakeoverSwitch
                  conversationId={selected.id}
                  enabled={selected.humanTakeover || Boolean(selected.aiPausedUntil && selected.aiPausedUntil > new Date())}
                  lang={lang}
                  readOnly={!canReply}
                />
              </div>

              <InboxOptimisticProvider conversationId={selected.id} serverCount={thread.length}>
                <InboxThread
                  conversationId={selected.id}
                  initialMessages={thread}
                  initialHasMore={hasMoreOlder}
                  lang={lang}
                />

                {canReply ? (
                  <ReplyBox key={selected.id} conversationId={selected.id} lang={lang} />
                ) : (
                  <p className="border-t border-white/[0.06] px-4 py-3 text-center text-xs text-muted-foreground">
                    {bn ? "আপনার শুধু দেখার অনুমতি আছে, তাই রিপ্লাই দেওয়া যাবে না।" : "You have view-only access, so you can't reply."}
                  </p>
                )}
              </InboxOptimisticProvider>
            </Card>
          ) : (
            <div className="hidden lg:block">
              <EmptyState title={bn ? "একটি কনভারসেশন সিলেক্ট করুন" : "Select a conversation"} />
            </div>
          )}

          {selected && (
            <Card
              className={cn(
                "scrollbar-thin overflow-y-auto p-4 lg:col-span-2 lg:block lg:max-h-[calc(100vh-220px)] xl:col-span-1",
                hasExplicitChat ? "block" : "hidden",
              )}
            >
              <h3 className="font-semibold">{bn ? "কাস্টমার ও অর্ডার" : "Customer & orders"}</h3>
              {selected.humanTakeover && selected.takeoverReason && (
                <p className="mt-3 rounded-lg bg-amber-400/10 p-2.5 text-xs text-amber-200 ring-1 ring-amber-200">
                  {bn ? "হ্যান্ডঅফ:" : "Handoff:"} {selected.takeoverReason}
                </p>
              )}
              <Separator className="my-4" />
              {selected.orders.length === 0 ? (
                <p className="text-sm text-muted-foreground">{bn ? "এই চ্যাট থেকে এখনো কোনো অর্ডার আসেনি।" : "No orders from this chat yet."}</p>
              ) : (
                <ul className="space-y-3">
                  {selected.orders.map((o) => (
                    <li key={o.id} className="rounded-xl border p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{formatOrderCode(o.orderNumber, o.createdAt)}</span>
                        {canEditOrders ? <OrderStatusSelect orderId={o.id} status={o.status} lang={lang} /> : <OrderStatusBadge status={o.status} />}
                      </div>
                      <p className="mt-2 font-medium">{o.customerName}</p>
                      <p className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Phone className="h-3 w-3" /> {o.phone}
                      </p>
                      <p className="flex gap-1 text-xs text-muted-foreground">
                        <MapPin className="mt-0.5 h-3 w-3 shrink-0" /> {o.address}
                      </p>
                      <ul className="mt-2 space-y-0.5 border-t pt-2 text-xs text-slate-300">
                        {o.items.map((i) => (
                          <li key={i.id} className="flex justify-between gap-2">
                            <span>
                              {i.productTitle}
                              {i.variant ? ` (${i.variant})` : ""} × {i.quantity}
                            </span>
                            <span className="tabular-nums">{localDigits(formatMoney(i.lineTotal, workspace.currency), lang)}</span>
                          </li>
                        ))}
                        <li className="flex justify-between">
                          <span>{bn ? "ডেলিভারি" : "Delivery"}</span>
                          <span className="tabular-nums">{localDigits(formatMoney(o.deliveryCharge, workspace.currency), lang)}</span>
                        </li>
                      </ul>
                      <div className="mt-2 flex items-center justify-between">
                        <OrderStatusBadge status={o.status} />
                        <span className="font-semibold tabular-nums">{localDigits(formatMoney(o.total, workspace.currency), lang)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
