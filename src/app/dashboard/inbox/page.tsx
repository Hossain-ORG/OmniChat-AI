import Link from "next/link";
import { ArrowLeft, FlaskConical, MapPin, MessagesSquare, Package, Phone } from "lucide-react";
import type { ChannelType, Prisma } from "@prisma/client";
import { requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getI18n } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { fetchMetaUserProfile, type MetaProductCard } from "@/lib/meta";
import { cn, formatDateTime, formatMoney, formatNumber, formatOrderCode, initials, timeAgo, truncate } from "@/lib/utils";
import { merchantInboxFilterSchema } from "@/lib/validations/admin";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { AutoRefresh } from "@/components/shared/auto-refresh";
import { UrlFilters } from "@/components/shared/url-filters";
import { CHANNEL_LABEL, ChannelBadge, OrderStatusBadge } from "@/components/shared/status-badges";
import { ReplyBox } from "@/components/merchant/reply-box";
import { ThreadScroller } from "@/components/merchant/thread-scroller";
import { TakeoverSwitch } from "@/components/merchant/takeover-switch";
import { OrderStatusSelect } from "@/components/merchant/order-status-select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

export const metadata = { title: "Inbox" };

const AVATAR_TONE: Record<ChannelType, string> = {
  MESSENGER: "bg-sky-500/20 text-sky-300",
  INSTAGRAM: "bg-fuchsia-500/20 text-fuchsia-300",
  WEB: "bg-brand-500/20 text-brand-200",
  OTHERS: "bg-slate-500/20 text-slate-300",
};

export default async function InboxPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ workspace }, { lang }] = await Promise.all([requireWorkspace(), getI18n()]);
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const { c, q, channel: channelFilter, state: stateFilter } = merchantInboxFilterSchema.parse(await searchParams);

  const now = new Date();
  const channelWhere: Prisma.ConversationWhereInput =
    channelFilter === "SANDBOX"
      ? { externalUserId: { startsWith: "sandbox_" } }
      : channelFilter === "WEB"
        ? { channel: { type: "WEB" }, NOT: { externalUserId: { startsWith: "sandbox_" } } }
        : channelFilter
          ? { channel: { type: channelFilter } }
          : {};
  const where: Prisma.ConversationWhereInput = {
    workspaceId: workspace.id,
    ...channelWhere,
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
    sandboxCount,
    stateTotalCount,
    unreadChats,
    humanChats,
  ] = await Promise.all([
    prisma.conversation.findMany({
      where,
      orderBy: { lastMessageAt: "desc" },
      take: 100,
      include: {
        channel: { select: { type: true, name: true } },
        messages: { where: { role: { not: "SYSTEM" } }, orderBy: { createdAt: "desc" }, take: 1 },
      },
    }),
    prisma.conversation.count({ where: { workspaceId: workspace.id } }),
    prisma.conversation.count({ where: { workspaceId: workspace.id, channel: { type: "MESSENGER" } } }),
    prisma.conversation.count({ where: { workspaceId: workspace.id, channel: { type: "INSTAGRAM" } } }),
    prisma.conversation.count({
      where: { workspaceId: workspace.id, channel: { type: "WEB" }, NOT: { externalUserId: { startsWith: "sandbox_" } } },
    }),
    prisma.conversation.count({ where: { workspaceId: workspace.id, externalUserId: { startsWith: "sandbox_" } } }),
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
        where: { id: selectedId, workspaceId: workspace.id },
        include: { channel: true, orders: { orderBy: { createdAt: "desc" }, include: { items: true } } },
      })
    : null;
  const hasExplicitChat = Boolean(c && selected);
  const thread = selected
    ? (await prisma.message.findMany({ where: { conversationId: selected.id }, orderBy: { createdAt: "desc" }, take: 200 })).reverse()
    : [];

  if (selected && (!selected.customerName || !selected.customerAvatar) && selected.channel.accessToken && (selected.channel.type === "MESSENGER" || selected.channel.type === "INSTAGRAM")) {
    const profile = await fetchMetaUserProfile({
      channelType: selected.channel.type,
      accessToken: selected.channel.accessToken,
      userId: selected.externalUserId,
      pageId: selected.channel.externalId,
    });
    if (profile.name || profile.avatar) {
      const nextName = selected.customerName ?? profile.name;
      const nextAvatar = selected.customerAvatar ?? profile.avatar;
      await prisma.conversation.update({
        where: { id: selected.id },
        data: {
          ...(profile.name && !selected.customerName ? { customerName: profile.name } : {}),
          ...(profile.avatar && !selected.customerAvatar ? { customerAvatar: profile.avatar } : {}),
        },
      });
      selected.customerName = nextName;
      selected.customerAvatar = nextAvatar;
      const item = conversations.find((conv) => conv.id === selected.id);
      if (item) {
        item.customerName = nextName;
        item.customerAvatar = nextAvatar;
      }
    }
  }

  if (selected && selected.unreadCount > 0) {
    await prisma.conversation.update({ where: { id: selected.id }, data: { unreadCount: 0 } });
  }

  const tabHref = (next: { channel?: string; state?: string }) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (next.channel) params.set("channel", next.channel);
    if (next.state) params.set("state", next.state);
    const qs = params.toString();
    return qs ? `/dashboard/inbox?${qs}` : "/dashboard/inbox";
  };

  const channelTabs = [
    { key: undefined, label: bn ? "সব চ্যানেল" : "All", count: totalChats },
    { key: "MESSENGER", label: "Messenger", count: messengerCount },
    { key: "INSTAGRAM", label: "Instagram", count: instagramCount },
    { key: "WEB", label: bn ? "ওয়েবসাইট" : "Website", count: webCount },
    { key: "SANDBOX", label: bn ? "পরীক্ষা চ্যাট" : "Test chat", count: sandboxCount },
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
      c: id,
    })}`;
  const isSandboxConv = (conv: { externalUserId: string }) => conv.externalUserId.startsWith("sandbox_");
  const displayName = (conv: { customerName: string | null; externalUserId: string }) => {
    if (isSandboxConv(conv)) return bn ? "টেস্ট কাস্টমার" : "Test Customer";
    return conv.customerName ?? `Visitor ${conv.externalUserId.slice(-5)}`;
  };

  return (
    <div className="animate-fade-up space-y-5">
      <AutoRefresh intervalMs={5000} />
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
                    ? "bg-gradient-to-r from-[#1a7bff] to-[#8b5cff] text-white shadow-sm"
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
              <div className="grid grid-cols-4 gap-1">
                {stateTabs.map((tab) => {
                  const active = (stateFilter ?? undefined) === tab.key;
                  return (
                    <Link
                      key={tab.label}
                      href={tabHref({ channel: channelFilter, state: tab.key })}
                      className={cn(
                        "flex flex-col items-center justify-center rounded-lg px-1.5 py-1.5 text-center transition-all",
                        active
                          ? "bg-gradient-to-r from-[#1a7bff] to-[#8b5cff] text-white shadow-sm"
                          : "text-slate-400 hover:bg-white/[0.04] hover:text-white",
                      )}
                    >
                      <span className="truncate text-[11px] font-medium leading-tight">{tab.label}</span>
                      <span className={cn("mt-0.5 text-[10px] font-semibold tabular-nums leading-none", active ? "text-white/90" : "text-slate-500")}>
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
                          {isSandboxConv(conv) ? (
                            <Badge className="gap-1 border border-violet-400/30 bg-violet-500/15 text-violet-200 hover:bg-violet-500/20">
                              <FlaskConical className="h-3 w-3" />
                              {bn ? "পরীক্ষা চ্যাট" : "Test AI"}
                            </Badge>
                          ) : (
                            <ChannelBadge type={conv.channel.type} />
                          )}
                          {conv.humanTakeover && <Badge variant="warning">{bn ? "হিউম্যান" : "Human"}</Badge>}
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
                "h-[calc(100dvh-180px)] min-h-[420px] flex-col overflow-hidden lg:flex lg:h-[calc(100vh-220px)]",
                hasExplicitChat ? "flex" : "hidden",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b px-3 py-2.5 sm:px-4 sm:py-3">
                <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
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
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-semibold leading-tight">{displayName(selected)}</p>
                      {isSandboxConv(selected) && (
                        <Badge className="gap-1 border border-violet-400/30 bg-violet-500/15 text-violet-200">
                          <FlaskConical className="h-3 w-3" />
                          {bn ? "পরীক্ষা চ্যাট" : "Test AI"}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {isSandboxConv(selected)
                        ? bn
                          ? "পরীক্ষা করে দেখুন (Sandbox)"
                          : "Test AI Sandbox"
                        : `${CHANNEL_LABEL[selected.channel.type]} · ${selected.channel.name}`}
                    </p>
                  </div>
                </div>
                <TakeoverSwitch
                  conversationId={selected.id}
                  enabled={selected.humanTakeover || Boolean(selected.aiPausedUntil && selected.aiPausedUntil > new Date())}
                  lang={lang}
                />
              </div>

              <ThreadScroller watchKey={`${selected.id}:${thread.length}`}>
                {thread.map((m) => {
                  if (m.role === "SYSTEM") {
                    return (
                      <div key={m.id} className="flex justify-center">
                        <span className="rounded-full bg-white/[0.06] px-3 py-1 text-center text-[11px] text-muted-foreground ring-1 ring-white/10">
                          {m.content.replace(/\s*\[Product ID:[^\]]+\]/g, "")} · {formatDateTime(m.createdAt)}
                        </span>
                      </div>
                    );
                  }
                  const meta = m.metadata as {
                    productCards?: MetaProductCard[];
                    quickReplies?: string[];
                    imageUrls?: string[];
                    audioUrls?: string[];
                  } | null;
                  const cards = meta?.productCards ?? [];
                  const quickReplies = meta?.quickReplies ?? [];
                  const customerImages = meta?.imageUrls ?? [];
                  const customerAudios = meta?.audioUrls ?? [];
                  const cleanText = m.content.replace(/\s*\[Product ID:[^\]]+\]/g, "");
                  const hideAutoImageTag =
                    customerImages.length > 0 && cleanText.trim() === "[Customer sent an image]";
                  return (
                    <div key={m.id} className={cn("flex flex-col gap-2", m.role === "CUSTOMER" ? "items-start" : "items-end")}>
                      <div
                        className={cn(
                          "max-w-[78%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm shadow-soft",
                          m.role === "CUSTOMER" && "rounded-bl-md bg-[#161b2c] text-slate-100 ring-1 ring-white/10",
                          m.role === "AI" && "rounded-br-md bg-gradient-to-br from-[#4f46e5] to-[#6366f1] text-white",
                          m.role === "AGENT" && "rounded-br-md bg-emerald-600 text-white",
                        )}
                      >
                        {customerImages.length > 0 && (
                          <div className={cn("grid gap-2", customerImages.length > 1 ? "grid-cols-2" : "grid-cols-1", !hideAutoImageTag && "mb-2")}>
                            {customerImages.map((url, idx) => (
                              <a key={`${m.id}-img-${idx}`} href={url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-white/10">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={url}
                                  alt={bn ? "কাস্টমারের পাঠানো ছবি" : "Customer image"}
                                  referrerPolicy="no-referrer"
                                  className="max-h-60 w-full object-cover transition-transform hover:scale-[1.02]"
                                  loading="lazy"
                                />
                              </a>
                            ))}
                          </div>
                        )}
                        {customerAudios.length > 0 && (
                          <div className="mb-2 space-y-1.5">
                            {customerAudios.map((url, idx) => (
                              <audio key={`${m.id}-audio-${idx}`} controls preload="metadata" src={url} className="h-8 w-full min-w-[220px] max-w-[260px]" />
                            ))}
                          </div>
                        )}
                        {!hideAutoImageTag && cleanText}
                        <p className={cn("mt-1 text-[10px]", m.role === "CUSTOMER" ? "text-muted-foreground" : "text-white/70")}>
                          {m.role === "AI" ? (bn ? "AI অ্যাসিস্ট্যান্ট" : "AI assistant") : m.role === "AGENT" ? (bn ? "আপনি" : "You") : bn ? "কাস্টমার" : "Customer"} · {formatDateTime(m.createdAt)}
                        </p>
                      </div>

                      {cards.length > 0 && (
                        <div className="scrollbar-thin flex max-w-[85%] gap-2.5 overflow-x-auto pb-1">
                          {cards.map((card) => (
                            <div
                              key={card.id}
                              className="w-44 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#121626] shadow-soft"
                            >
                              {card.imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={card.imageUrl} alt={card.title} className="h-28 w-full object-cover" loading="lazy" />
                              ) : (
                                <div className="flex h-28 w-full items-center justify-center bg-white/[0.03] text-muted-foreground">
                                  <Package className="h-6 w-6" />
                                </div>
                              )}
                              <div className="space-y-1 p-2.5">
                                <p className="line-clamp-2 text-xs font-semibold text-white" title={card.title}>
                                  {card.title}
                                </p>
                                <p className="text-[11px] font-medium text-indigo-300">{card.priceText}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {quickReplies.length > 0 && (
                        <div className="flex max-w-[85%] flex-wrap justify-end gap-1.5">
                          {quickReplies.map((opt) => (
                            <span
                              key={opt}
                              className="rounded-full border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-200"
                            >
                              {opt}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </ThreadScroller>

              <ReplyBox conversationId={selected.id} lang={lang} />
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
                        <span className="font-semibold">{formatOrderCode(o.orderNumber, workspace.name)}</span>
                        <OrderStatusSelect orderId={o.id} status={o.status} lang={lang} />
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
                            <span className="tabular-nums">{formatMoney(i.lineTotal, workspace.currency)}</span>
                          </li>
                        ))}
                        <li className="flex justify-between">
                          <span>Delivery</span>
                          <span className="tabular-nums">{formatMoney(o.deliveryCharge, workspace.currency)}</span>
                        </li>
                      </ul>
                      <div className="mt-2 flex items-center justify-between">
                        <OrderStatusBadge status={o.status} />
                        <span className="font-semibold tabular-nums">{formatMoney(o.total, workspace.currency)}</span>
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
