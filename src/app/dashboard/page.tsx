import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Bot, Coins, MessageSquareText, MessagesSquare, ReceiptText, Sparkles, Wallet } from "lucide-react";
import type { ChannelType } from "@prisma/client";
import { requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { totalCredits } from "@/lib/credits";
import { dailyComments, dailyMessages, dailyOrders } from "@/lib/analytics";
import { getI18n } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { formatDateTime, formatMoney, formatNumber, formatOrderCode } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { CHANNEL_LABEL, ChannelBadge, OrderStatusBadge } from "@/components/shared/status-badges";
import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { SetupChecklist } from "@/components/merchant/setup-checklist";
import { SandboxChat } from "@/components/merchant/sandbox-chat";
import { TrendChart } from "@/components/charts/trend-chart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const CHANNEL_STYLE: Partial<Record<ChannelType, { bar: string; icon: ReactNode }>> = {
  MESSENGER: { bar: "from-[#0a7cff] to-[#8b5cff]", icon: <FacebookIcon className="h-4 w-4 text-[#4c9dff]" /> },
  INSTAGRAM: { bar: "from-[#ff4f8b] to-[#ffb547]", icon: <InstagramIcon className="h-4 w-4 text-[#ff7aa8]" /> },
};

export default async function OverviewPage() {
  const { workspace, user } = await requireWorkspace();
  const { lang, t } = await getI18n();
  const o = t.overview;
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const wsId = workspace.id;
  const isCreator = workspace.businessType === "CONTENT_CREATOR";
  const bn = lang === "bn";
  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [
    totalMessages,
    aiReplies,
    conversations,
    ordersCount,
    revenue,
    messages7d,
    recentOrders,
    channelBreakdown,
    creditsUsed,
    msgSeries,
    orderSeries,
    commentSeries,
    activeProductsCount,
    metaChannelsCount,
    creatorResources,
  ] = await Promise.all([
    prisma.message.count({ where: { workspaceId: wsId, role: { in: ["CUSTOMER", "AI", "AGENT"] } } }),
    prisma.message.count({ where: { workspaceId: wsId, role: "AI" } }),
    prisma.conversation.count({ where: { workspaceId: wsId } }),
    isCreator ? Promise.resolve(0) : prisma.order.count({ where: { workspaceId: wsId } }),
    isCreator ? Promise.resolve({ _sum: { total: 0 } }) : prisma.order.aggregate({ where: { workspaceId: wsId, status: "CONFIRMED" }, _sum: { total: true } }),
    prisma.message.count({ where: { workspaceId: wsId, role: "CUSTOMER", createdAt: { gte: since7d } } }),
    isCreator ? Promise.resolve([]) : prisma.order.findMany({ where: { workspaceId: wsId }, orderBy: { createdAt: "desc" }, take: 6, include: { items: true } }),
    isCreator ? Promise.resolve([]) : prisma.order.groupBy({ by: ["channelType"], where: { workspaceId: wsId }, _count: { _all: true } }),
    prisma.creditTransaction.aggregate({ where: { workspaceId: wsId, type: "USAGE" }, _sum: { amount: true } }),
    dailyMessages(wsId),
    dailyOrders(wsId),
    dailyComments(wsId),
    isCreator ? Promise.resolve(0) : prisma.product.count({ where: { workspaceId: wsId, isActive: true } }),
    prisma.channel.count({ where: { workspaceId: wsId, type: { in: ["MESSENGER", "INSTAGRAM"] }, isActive: true } }),
    isCreator
      ? prisma.creatorPostResource.findMany({
          where: { workspaceId: wsId },
          orderBy: { sentCount: "desc" },
          take: 6,
        })
      : Promise.resolve([]),
  ]);
  const creatorSentTotal = creatorResources.reduce((sum, r) => sum + r.sentCount, 0);
  const credits = totalCredits(workspace);
  const channels: ChannelType[] = ["MESSENGER", "INSTAGRAM"];
  const metaOrders = channels.reduce((sum, c) => sum + (channelBreakdown.find((b) => b.channelType === c)?._count._all ?? 0), 0);
  const comments14 = commentSeries.comments.reduce((a, b) => a + b, 0);
  const hasProducts = activeProductsCount > 0;
  const hasBusinessInfo = Boolean(workspace.businessDescription || workspace.paymentPolicy || workspace.supportPhone);
  const hasChannel = metaChannelsCount > 0 || conversations > 0;

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={o.eyebrow}
        title={`${o.welcome} ${user.name.split(" ")[0]}`}
        description={o.sub(workspace.name)}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SetupChecklist
              hasProducts={hasProducts}
              hasBusinessInfo={hasBusinessInfo}
              hasChannel={hasChannel}
              publicKey={workspace.publicKey}
              workspaceName={workspace.name}
              lang={lang}
            />
            <SandboxChat
              publicKey={workspace.publicKey}
              workspaceName={workspace.name}
              businessType={workspace.businessType}
              initialAiInstructions={workspace.aiInstructions}
              lang={lang}
            />
            <Button asChild>
              <Link href="/dashboard/inbox">
                {o.openInbox} <ArrowRight />
              </Link>
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={o.totalMessages} value={n(totalMessages)} hint={o.totalMessagesHint(n(messages7d))} icon={<MessagesSquare />} />
        <StatCard label={o.aiReplies} value={n(aiReplies)} hint={o.aiRepliesHint(n(conversations), n(-(creditsUsed._sum.amount ?? 0)))} icon={<Bot />} tone="violet" />
        <StatCard
          label={isCreator ? (bn ? "পোস্ট রিসোর্স" : "Post Resources") : o.orders}
          value={n(isCreator ? creatorResources.length : ordersCount)}
          hint={
            isCreator
              ? bn
                ? `${n(creatorSentTotal)} বার পাঠানো হয়েছে`
                : `${n(creatorSentTotal)} deliveries sent`
              : o.ordersHint(formatMoney(revenue._sum.total ?? 0, workspace.currency))
          }
          icon={isCreator ? <Sparkles /> : <ReceiptText />}
          tone="emerald"
        />
        <StatCard
          label={o.credits}
          value={<span className={credits === 0 ? "text-rose-400" : undefined}>{n(credits)}</span>}
          hint={o.creditsHint(n(workspace.freeCredits), n(workspace.paidCredits))}
          icon={credits === 0 ? <Wallet /> : <Coins />}
          tone={credits === 0 ? "rose" : "amber"}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle>{o.activity}</CardTitle>
            <CardDescription>{o.activitySub}</CardDescription>
          </CardHeader>
          <CardContent>
            <TrendChart
              lang={lang}
              days={msgSeries.days}
              height={260}
              series={[
                { key: "customer", label: o.customer, color: "#338ced", values: msgSeries.customer },
                { key: "ai", label: o.ai, color: "#e24d8b", values: msgSeries.ai },
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{o.byChannel}</CardTitle>
            <CardDescription>{o.byChannelSub}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {channels.map((type) => {
              const count = channelBreakdown.find((c) => c.channelType === type)?._count._all ?? 0;
              const pct = metaOrders > 0 ? Math.round((count / metaOrders) * 100) : 0;
              const style = CHANNEL_STYLE[type];
              return (
                <div key={type}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-slate-200">
                      {style?.icon}
                      {CHANNEL_LABEL[type]}
                    </span>
                    <span className="font-semibold tabular-nums text-white">
                      {n(count)} <span className="font-normal text-slate-400">· {localDigits(pct, lang)}%</span>
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
                    <div className={`h-full rounded-full bg-gradient-to-r ${style?.bar}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
            <div className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-gradient-to-r from-[#8b5cff]/15 to-[#ff4f8b]/10 p-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-[#8b5cff] to-[#d946ef] text-white">
                <MessageSquareText className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-slate-400">{o.commentsTotal} · 14d</p>
                <p className="text-lg font-semibold tabular-nums text-white">{n(comments14)}</p>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/dashboard/comments">
                  <ArrowRight />
                </Link>
              </Button>
            </div>
            <div className="space-y-1.5 border-t border-white/[0.06] pt-4 text-sm">
              <Link href="/dashboard/channels" className="block font-medium text-[#7db4ff] hover:text-white">
                {o.connect}
              </Link>
              <Link
                href={isCreator ? "/dashboard/creator-resources" : "/dashboard/products"}
                className="block font-medium text-[#7db4ff] hover:text-white"
              >
                {isCreator ? (bn ? "পোস্ট রিসোর্স ম্যানেজ করুন" : "Manage post resources") : o.catalog}
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className={`mt-6 grid gap-6 ${isCreator ? "" : "lg:grid-cols-2"}`}>
        {!isCreator && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>{o.ordersChart}</CardTitle>
              <CardDescription>{o.ordersChartSub}</CardDescription>
            </CardHeader>
            <CardContent>
              <TrendChart lang={lang} kind="bar" days={orderSeries.days} height={210} series={[{ key: "orders", label: o.orders, color: "#22d3a6", values: orderSeries.orders }]} />
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{o.comments}</CardTitle>
            <CardDescription>{o.commentsSub}</CardDescription>
          </CardHeader>
          <CardContent>
            <TrendChart lang={lang} kind="bar" days={commentSeries.days} height={210} series={[{ key: "comments", label: o.commentsTotal, color: "#a78bff", values: commentSeries.comments }]} />
          </CardContent>
        </Card>
      </div>

      {isCreator ? (
        <Card className="mt-6 overflow-hidden">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-4">
            <div>
              <CardTitle>{bn ? "পোস্ট রিসোর্স অটোমেশন" : "Post Resource Automations"}</CardTitle>
              <CardDescription>
                {bn ? "কোন পোস্ট থেকে কতবার রিসোর্স পাঠানো হয়েছে" : "Top post resources by inbox delivery count"}
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/dashboard/creator-resources">
                {o.viewAll} <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          {creatorResources.length === 0 ? (
            <CardContent>
              <EmptyState
                icon={<Sparkles />}
                title={bn ? "এখনো কোনো পোস্ট রিসোর্স নেই" : "No post resources yet"}
                description={bn ? "পোস্টে লিংক, ছবি বা PDF যুক্ত করতে পোস্ট রিসোর্স পেজে যান।" : "Go to Post Resources to attach links, images, or PDFs to your posts."}
              />
            </CardContent>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{bn ? "শিরোনাম" : "Title"}</TableHead>
                  <TableHead>{bn ? "চ্যানেল" : "Channel"}</TableHead>
                  <TableHead>{bn ? "ট্রিগার" : "Trigger"}</TableHead>
                  <TableHead className="text-right">{bn ? "পাঠানো হয়েছে" : "Sent"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {creatorResources.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium text-white">{r.title}</TableCell>
                    <TableCell>
                      <ChannelBadge type={r.channelType} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{r.triggerMode}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-white">{n(r.sentCount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      ) : (
        <Card className="mt-6 overflow-hidden">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-4">
            <div>
              <CardTitle>{o.recentOrders}</CardTitle>
              <CardDescription>{o.recentOrdersSub}</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/dashboard/orders">
                {o.viewAll} <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          {recentOrders.length === 0 ? (
            <CardContent>
              <EmptyState icon={<ReceiptText />} title={o.noOrders} description={o.noOrdersBody} />
            </CardContent>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{o.order}</TableHead>
                  <TableHead>{o.items}</TableHead>
                  <TableHead>{o.channel}</TableHead>
                  <TableHead>{o.status}</TableHead>
                  <TableHead className="text-right">{o.total}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentOrders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell>
                      <p className="font-medium text-white">
                        {formatOrderCode(order.orderNumber, workspace.name)} · {order.customerName}
                      </p>
                      <p className="text-xs text-muted-foreground">{formatDateTime(order.createdAt)}</p>
                    </TableCell>
                    <TableCell className="max-w-[260px] truncate text-muted-foreground">{order.items.map((i) => `${i.productTitle} ×${i.quantity}`).join(", ")}</TableCell>
                    <TableCell>
                      <ChannelBadge type={order.channelType} />
                    </TableCell>
                    <TableCell>
                      <OrderStatusBadge status={order.status} />
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-white">{formatMoney(order.total, workspace.currency)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      )}
    </div>
  );
}
