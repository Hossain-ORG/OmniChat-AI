import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Bot, CalendarCheck2, Coins, MessageSquareText, MessagesSquare, ReceiptText, Sparkles, Wallet } from "lucide-react";
import type { ChannelType } from "@prisma/client";
import { redirect } from "next/navigation";
import { requireWorkspace } from "@/lib/auth";
import { firstAllowedPath, hasModule } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { totalCredits } from "@/lib/credits";
import { chartScopeText, dashboardSeries } from "@/lib/admin-dashboard";
import { dashPeriodLabel, dashRange, resolveDashPeriod } from "@/lib/dashboard-period";
import { dayKeyOf } from "@/lib/finance-shared";
import { getI18n } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { formatBookingCode, formatDateTime, formatMoney, formatNumber, formatOrderCode } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { CHANNEL_LABEL, ChannelBadge, OrderStatusBadge } from "@/components/shared/status-badges";
import { BookingStatusBadge } from "@/components/merchant/booking-row-actions";
import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { SetupChecklist } from "@/components/merchant/setup-checklist";
import { SandboxChat } from "@/components/merchant/sandbox-chat";
import { TrendChart } from "@/components/charts/trend-chart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DashboardPeriodFilter } from "@/components/admin/dashboard-period-filter";

const CHANNEL_STYLE: Partial<Record<ChannelType, { bar: string; icon: ReactNode }>> = {
  MESSENGER: { bar: "from-[#0a7cff] to-[#9b1cff]", icon: <FacebookIcon className="h-4 w-4 text-[#4c9dff]" /> },
  INSTAGRAM: { bar: "from-[#ff4f8b] to-[#ffb547]", icon: <InstagramIcon className="h-4 w-4 text-[#ff7aa8]" /> },
};

export default async function OverviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { workspace, user, access } = await requireWorkspace();
  // No "dashboard" permission: land on the first page this member may use instead.
  if (!hasModule(access, "dashboard")) redirect(firstAllowedPath(access));
  // A moderator only sees stats for the modules they can open.
  const can = (m: Parameters<typeof hasModule>[1]) => hasModule(access, m);
  const isOwner = access.role === "OWNER";
  const { lang, t } = await getI18n();
  const o = t.overview;
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const wsId = workspace.id;
  const isCreator = workspace.businessType === "CONTENT_CREATOR";
  const sellsProducts = !isCreator && (workspace.businessType === "PRODUCT_STORE" || workspace.businessType === "BOTH");
  const sellsServices = !isCreator && (workspace.businessType === "SERVICE_BUSINESS" || workspace.businessType === "BOTH");
  /** Order / booking data is shown (and loaded) only with the orders / bookings module. */
  const hasProducts = sellsProducts && can("orders");
  const hasServices = sellsServices && can("bookings");
  const showCreator = isCreator && can("creator");
  const showInbox = can("inbox");
  const showComments = can("comments");
  const showChannelCard =
    hasProducts || hasServices || showComments || can("channels") || showCreator ||
    (sellsProducts && can("products")) || (sellsServices && can("services"));
  const isBoth = hasProducts && hasServices;
  const bn = lang === "bn";
  const params = await searchParams;
  const period = resolveDashPeriod(params.view, params.at);
  const periodLabel = dashPeriodLabel(period.view, period.at, lang);
  const chartScope = chartScopeText(period.view, period.bucket, periodLabel, bn);
  const range = dashRange(period);
  // Everything below counts only the chosen period ("all" = since the start).
  const when = range.gte || range.lt ? { createdAt: range } : {};

  const [
    totalMessages,
    aiReplies,
    conversations,
    ordersCount,
    revenue,
    bookingsCount,
    bookingRevenue,
    customerMessages,
    recentOrders,
    recentBookings,
    channelBreakdown,
    bookingChannelBreakdown,
    creditsUsed,
    series,
    activeProductsCount,
    activeServicesCount,
    metaChannelsCount,
    creatorResources,
  ] = await Promise.all([
    prisma.message.count({ where: { workspaceId: wsId, role: { in: ["CUSTOMER", "AI", "AGENT"] }, ...when } }),
    prisma.message.count({ where: { workspaceId: wsId, role: "AI", ...when } }),
    prisma.conversation.count({ where: { workspaceId: wsId, ...when } }),
    // Orders from the test chat are not real sales.
    hasProducts ? prisma.order.count({ where: { workspaceId: wsId, isTest: false, ...when } }) : Promise.resolve(0),
    hasProducts
      ? prisma.order.aggregate({ where: { workspaceId: wsId, isTest: false, status: "CONFIRMED", ...when }, _sum: { total: true } })
      : Promise.resolve({ _sum: { total: 0 } }),
    hasServices ? prisma.booking.count({ where: { workspaceId: wsId, isTest: false, ...when } }) : Promise.resolve(0),
    hasServices
      ? prisma.booking.aggregate({
          where: { workspaceId: wsId, isTest: false, status: { in: ["CONFIRMED", "COMPLETED"] }, ...when },
          _sum: { price: true },
        })
      : Promise.resolve({ _sum: { price: 0 } }),
    prisma.message.count({ where: { workspaceId: wsId, role: "CUSTOMER", ...when } }),
    hasProducts
      ? prisma.order.findMany({ where: { workspaceId: wsId }, orderBy: { createdAt: "desc" }, take: 6, include: { items: true } })
      : Promise.resolve([]),
    hasServices
      ? prisma.booking.findMany({
          where: { workspaceId: wsId, isTest: false },
          orderBy: { createdAt: "desc" },
          take: 6,
          include: { service: { select: { title: true } } },
        })
      : Promise.resolve([]),
    hasProducts
      ? prisma.order.groupBy({ by: ["channelType"], where: { workspaceId: wsId, isTest: false, ...when }, _count: { _all: true } })
      : Promise.resolve([]),
    hasServices
      ? prisma.booking.groupBy({ by: ["channelType"], where: { workspaceId: wsId, isTest: false, ...when }, _count: { _all: true } })
      : Promise.resolve([]),
    prisma.creditTransaction.aggregate({ where: { workspaceId: wsId, type: "USAGE", ...when }, _sum: { amount: true } }),
    dashboardSeries(period.bucket, period.keys, { workspaceId: wsId, bookings: hasServices }),
    sellsProducts ? prisma.product.count({ where: { workspaceId: wsId, isActive: true } }) : Promise.resolve(0),
    sellsServices ? prisma.service.count({ where: { workspaceId: wsId, isActive: true } }) : Promise.resolve(0),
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
  const channelCountFor = (c: ChannelType) =>
    (channelBreakdown.find((b) => b.channelType === c)?._count._all ?? 0) +
    (bookingChannelBreakdown.find((b) => b.channelType === c)?._count._all ?? 0);
  const metaOrders = channels.reduce((sum, c) => sum + channelCountFor(c), 0);
  const commentsInPeriod = series.comments.reduce((a, b) => a + b, 0);
  const hasCatalogItems = isCreator
    ? creatorResources.length > 0
    : activeProductsCount > 0 || activeServicesCount > 0;
  const hasBusinessInfo = Boolean(workspace.businessDescription || workspace.paymentPolicy || workspace.supportPhone);
  const hasChannel = metaChannelsCount > 0 || conversations > 0;
  const orderRev = revenue._sum.total ?? 0;
  const bookingRev = bookingRevenue._sum.price ?? 0;
  const combinedRev = orderRev + bookingRev;

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={o.eyebrow}
        title={`${o.welcome} ${user.name.split(" ")[0]}`}
        description={o.sub(workspace.name)}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DashboardPeriodFilter view={period.view} at={period.at} today={dayKeyOf()} lang={lang} basePath="/dashboard" />
            {/* Only after the profile-type step (layout modal), so the two never open together. */}
            {isOwner && workspace.onboardingCompleted && <SetupChecklist
              hasProducts={hasCatalogItems}
              hasBusinessInfo={hasBusinessInfo}
              hasChannel={hasChannel}
              publicKey={workspace.publicKey}
              workspaceName={workspace.name}
              lang={lang}
            />}
            {isOwner && <SandboxChat
              publicKey={workspace.publicKey}
              workspaceName={workspace.name}
              businessType={workspace.businessType}
              lang={lang}
            />}
            {showInbox && (
              <Button asChild>
                <Link href="/dashboard/inbox">
                  {o.openInbox} <ArrowRight />
                </Link>
              </Button>
            )}
          </div>
        }
      />

      <StatGrid cols={4}>
        {showInbox && <StatCard label={o.totalMessages} value={n(totalMessages)} hint={o.totalMessagesHint(n(customerMessages))} icon={<MessagesSquare />} />}
        {showInbox && <StatCard label={o.aiReplies} value={n(aiReplies)} hint={o.aiRepliesHint(n(conversations), n(-(creditsUsed._sum.amount ?? 0)))} icon={<Bot />} tone="violet" />}
        {(isCreator ? showCreator : hasProducts || hasServices) && <StatCard
          label={
            isCreator
              ? bn
                ? "পোস্ট রিসোর্স"
                : "Post Resources"
              : isBoth
                ? bn
                  ? "অর্ডার ও বুকিং"
                  : "Orders & Bookings"
                : hasServices
                  ? bn
                    ? "মোট বুকিং"
                    : "Total Bookings"
                  : o.orders
          }
          value={n(
            isCreator
              ? creatorResources.length
              : isBoth
                ? ordersCount + bookingsCount
                : hasServices
                  ? bookingsCount
                  : ordersCount,
          )}
          hint={
            isCreator
              ? bn
                ? `${n(creatorSentTotal)} বার পাঠানো হয়েছে`
                : `${n(creatorSentTotal)} deliveries sent`
              : isBoth
                ? bn
                  ? `${n(ordersCount)} অর্ডার · ${n(bookingsCount)} বুকিং · ${localDigits(formatMoney(combinedRev, workspace.currency), lang)}`
                  : `${n(ordersCount)} orders · ${n(bookingsCount)} bookings · ${localDigits(formatMoney(combinedRev, workspace.currency), lang)}`
                : hasServices
                  ? bn
                    ? `আয় ${localDigits(formatMoney(bookingRev, workspace.currency), lang)}`
                    : `${localDigits(formatMoney(bookingRev, workspace.currency), lang)} confirmed`
                  : o.ordersHint(localDigits(formatMoney(orderRev, workspace.currency), lang))
          }
          icon={isCreator ? <Sparkles /> : hasServices && !hasProducts ? <CalendarCheck2 /> : <ReceiptText />}
          tone="emerald"
        />}
        <StatCard
          label={o.credits}
          value={<span className={credits === 0 ? "text-rose-400" : undefined}>{n(credits)}</span>}
          hint={o.creditsHint(n(workspace.freeCredits), n(workspace.paidCredits))}
          icon={credits === 0 ? <Wallet /> : <Coins />}
          tone={credits === 0 ? "rose" : "amber"}
        />
      </StatGrid>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        {showInbox && <Card className="xl:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle>{o.activity}</CardTitle>
            <CardDescription>{`${o.activitySub} · ${chartScope}`}</CardDescription>
          </CardHeader>
          <CardContent>
            <TrendChart
              lang={lang}
              days={series.keys}
              height={260}
              series={[
                { key: "customer", label: o.customer, color: "#338ced", values: series.customer },
                { key: "ai", label: o.ai, color: "#e24d8b", values: series.ai },
              ]}
            />
          </CardContent>
        </Card>}

        {showChannelCard && <Card className={showInbox ? undefined : "xl:col-span-3"}>
          <CardHeader>
            <CardTitle>{o.byChannel}</CardTitle>
            <CardDescription>{o.byChannelSub}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {(hasProducts || hasServices) && channels.map((type) => {
              const count = channelCountFor(type);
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
            {showComments && <div className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-gradient-to-r from-[#9b1cff]/15 to-[#ff4f8b]/10 p-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-[#9b1cff] to-[#d946ef] text-white">
                <MessageSquareText className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-slate-400">{o.commentsTotal} · {chartScope}</p>
                <p className="text-lg font-semibold tabular-nums text-white">{n(commentsInPeriod)}</p>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/dashboard/comments">
                  <ArrowRight />
                </Link>
              </Button>
            </div>}
            <div className="space-y-1.5 border-t border-white/[0.06] pt-4 text-sm">
              {can("channels") && <Link href="/dashboard/channels" className="block font-medium text-[#7db4ff] hover:text-white">
                {o.connect}
              </Link>}
              {isCreator ? (
                showCreator && <Link href="/dashboard/creator-resources" className="block font-medium text-[#7db4ff] hover:text-white">
                  {bn ? "পোস্ট রিসোর্স ম্যানেজ করুন" : "Manage post resources"}
                </Link>
              ) : (
                <>
                  {sellsProducts && can("products") && (
                    <Link href="/dashboard/products" className="block font-medium text-[#7db4ff] hover:text-white">
                      {isBoth ? (bn ? "প্রোডাক্ট ক্যাটালগ" : "Manage products") : o.catalog}
                    </Link>
                  )}
                  {sellsServices && can("services") && (
                    <Link href="/dashboard/services" className="block font-medium text-[#7db4ff] hover:text-white">
                      {bn ? "সার্ভিস ক্যাটালগ" : "Manage services"}
                    </Link>
                  )}
                </>
              )}
            </div>
          </CardContent>
        </Card>}
      </div>

      <div className={`mt-6 grid gap-6 ${isCreator || !(hasProducts || hasServices) || !showComments ? "" : "lg:grid-cols-2"}`}>
        {!isCreator && (hasProducts || hasServices) && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>
                {isBoth
                  ? bn
                    ? "অর্ডার ও বুকিং"
                    : "Orders & Bookings"
                  : hasServices
                    ? bn
                      ? "বুকিং ট্রেন্ড"
                      : "Bookings"
                    : o.ordersChart}
              </CardTitle>
              <CardDescription>
                {chartScope}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TrendChart
                lang={lang}
                kind="bar"
                days={series.keys}
                height={210}
                series={[
                  ...(hasProducts
                    ? [{ key: "orders", label: o.orders, color: "#22d3a6", values: series.orders }]
                    : []),
                  ...(hasServices
                    ? [{ key: "bookings", label: bn ? "বুকিং" : "Bookings", color: "#38bdf8", values: series.bookings }]
                    : []),
                ]}
              />
            </CardContent>
          </Card>
        )}
        {showComments && <Card>
          <CardHeader className="pb-2">
            <CardTitle>{o.comments}</CardTitle>
            <CardDescription>{`${o.commentsSub} · ${chartScope}`}</CardDescription>
          </CardHeader>
          <CardContent>
            <TrendChart lang={lang} kind="bar" days={series.keys} height={210} series={[{ key: "comments", label: o.commentsTotal, color: "#a78bff", values: series.comments }]} />
          </CardContent>
        </Card>}
      </div>

      {isCreator ? (
        showCreator && <Card className="mt-6 overflow-hidden">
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
        <>
          {hasProducts && (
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
                          <p className="whitespace-nowrap font-medium tabular-nums text-white">{formatOrderCode(order.orderNumber, order.createdAt)}</p>
                          <p className="max-w-[160px] truncate text-xs text-slate-300 sm:max-w-none">{order.customerName}</p>
                          <p className="whitespace-nowrap text-[11px] text-muted-foreground">{formatDateTime(order.createdAt)}</p>
                        </TableCell>
                        <TableCell className="max-w-[180px] truncate text-muted-foreground sm:max-w-[260px]">{order.items.map((i) => `${i.productTitle} ×${i.quantity}`).join(", ")}</TableCell>
                        <TableCell>
                          <ChannelBadge type={order.channelType} />
                        </TableCell>
                        <TableCell>
                          <OrderStatusBadge status={order.status} />
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums text-white">{localDigits(formatMoney(order.total, workspace.currency), lang)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          )}

          {hasServices && (
            <Card className="mt-6 overflow-hidden">
              <CardHeader className="flex-row items-center justify-between space-y-0 pb-4">
                <div>
                  <CardTitle>{bn ? "সাম্প্রতিক বুকিং" : "Recent Bookings"}</CardTitle>
                  <CardDescription>
                    {bn ? "সর্বশেষ সার্ভিস বুকিং ও অ্যাপয়েন্টমেন্ট" : "Latest service bookings and appointments"}
                  </CardDescription>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/dashboard/bookings">
                    {o.viewAll} <ArrowRight />
                  </Link>
                </Button>
              </CardHeader>
              {recentBookings.length === 0 ? (
                <CardContent>
                  <EmptyState
                    icon={<CalendarCheck2 />}
                    title={bn ? "এখনো কোনো বুকিং নেই" : "No bookings yet"}
                    description={
                      bn
                        ? "কাস্টমার চ্যাটে সার্ভিস বুক করলে এখানে দেখা যাবে।"
                        : "Service bookings made in chat will appear here."
                    }
                  />
                </CardContent>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{bn ? "বুকিং" : "Booking"}</TableHead>
                      <TableHead>{bn ? "সার্ভিস" : "Service"}</TableHead>
                      <TableHead>{o.channel}</TableHead>
                      <TableHead>{o.status}</TableHead>
                      <TableHead className="text-right">{bn ? "ফি" : "Fee"}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentBookings.map((b) => (
                      <TableRow key={b.id}>
                        <TableCell>
                          <p className="font-medium text-white">
                            {formatBookingCode(b.bookingNumber, b.createdAt)} · {b.customerName}
                          </p>
                          <p className="text-xs text-muted-foreground">{formatDateTime(b.createdAt)}</p>
                        </TableCell>
                        <TableCell className="max-w-[260px] truncate text-muted-foreground">
                          {b.service?.title ?? b.serviceTitle}
                        </TableCell>
                        <TableCell>
                          <ChannelBadge type={b.channelType} />
                        </TableCell>
                        <TableCell>
                          <BookingStatusBadge status={b.status} lang={lang} />
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums text-white">
                          {localDigits(formatMoney(b.price, workspace.currency), lang)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
