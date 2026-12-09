import Link from "next/link";
import { Activity, ArrowRight, Bot, Building2, CircleDollarSign, Coins, MessageCircle, ReceiptText, ShieldAlert, Users } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { dailyComments, dailyMessages, dailyOrders } from "@/lib/analytics";
import { getLang } from "@/lib/i18n-server";
import { TrendChart } from "@/components/charts/trend-chart";
import { prisma } from "@/lib/prisma";
import { formatDateTime, formatMoney, formatNumber, timeAgo } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { AutoRefresh } from "@/components/shared/auto-refresh";
import { ChannelBadge, CreditTxBadge, OrderStatusBadge, WorkspaceStatusBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Platform overview" };

const DAY = 24 * 60 * 60 * 1000;

export default async function AdminOverviewPage() {
  await requireSuperAdmin();
  const since24h = new Date(Date.now() - DAY);
  const since7d = new Date(Date.now() - 7 * DAY);

  const [
    workspaces,
    suspended,
    users,
    conversations,
    aiMessages,
    aiMessages24h,
    orders,
    orderValue,
    creditsUsed,
    creditsBalance,
    lowCredit,
    failures24h,
    recentOrders,
    recentTx,
    topWorkspaces,
  ] = await Promise.all([
    prisma.workspace.count(),
    prisma.workspace.count({ where: { status: "SUSPENDED" } }),
    prisma.user.count(),
    prisma.conversation.count(),
    prisma.message.count({ where: { role: "AI" } }),
    prisma.message.count({ where: { role: "AI", createdAt: { gte: since24h } } }),
    prisma.order.count(),
    prisma.order.aggregate({ where: { status: { not: "CANCELLED" } }, _sum: { total: true } }),
    prisma.creditTransaction.aggregate({ where: { type: "USAGE" }, _sum: { amount: true } }),
    prisma.workspace.aggregate({ _sum: { freeCredits: true, paidCredits: true } }),
    prisma.workspace.count({ where: { needsCreditTopUp: true } }),
    prisma.message.count({ where: { role: "SYSTEM", content: { startsWith: "AI reply failed" }, createdAt: { gte: since24h } } }),
    prisma.order.findMany({ orderBy: { createdAt: "desc" }, take: 6, include: { workspace: { select: { id: true, name: true } } } }),
    prisma.creditTransaction.findMany({ orderBy: { createdAt: "desc" }, take: 6, include: { workspace: { select: { id: true, name: true } } } }),
    prisma.workspace.findMany({
      take: 5,
      orderBy: { orders: { _count: "desc" } },
      select: { id: true, name: true, status: true, freeCredits: true, paidCredits: true, _count: { select: { orders: true, conversations: true } } },
    }),
  ]);

  const [usage7d, msgSeries, orderSeries, commentSeries, lang] = await Promise.all([
    prisma.creditTransaction.aggregate({ where: { type: "USAGE", createdAt: { gte: since7d } }, _sum: { amount: true } }),
    dailyMessages(null),
    dailyOrders(null),
    dailyComments(null),
    getLang(),
  ]);
  const bn = lang === "bn";
  const outstanding = (creditsBalance._sum.freeCredits ?? 0) + (creditsBalance._sum.paidCredits ?? 0);

  return (
    <div className="animate-fade-up">
      <AutoRefresh intervalMs={15000} />
      <PageHeader
        eyebrow="Super Admin"
        title="Platform overview"
        description="Every merchant, conversation, order and credit across OmniChat AI."
        actions={
          <Button asChild>
            <Link href="/admin/workspaces">
              Manage workspaces <ArrowRight />
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Workspaces / merchants" value={formatNumber(workspaces)} hint={`${suspended} suspended · ${lowCredit} need top-up`} icon={<Building2 />} />
        <StatCard label="Users" value={formatNumber(users)} hint="Merchant owners, staff & admins" icon={<Users />} tone="sky" />
        <StatCard label="Conversations" value={formatNumber(conversations)} hint="Across Messenger & Instagram" icon={<MessageCircle />} tone="violet" />
        <StatCard label="AI messages sent" value={formatNumber(aiMessages)} hint={`${formatNumber(aiMessages24h)} in the last 24h`} icon={<Bot />} tone="brand" />
        <StatCard label="Orders booked" value={formatNumber(orders)} hint="All tenants, all channels" icon={<ReceiptText />} tone="emerald" />
        <StatCard label="Gross order value" value={formatMoney(orderValue._sum.total ?? 0)} hint="Excluding cancelled orders" icon={<CircleDollarSign />} tone="emerald" />
        <StatCard label="Credits consumed" value={formatNumber(-(creditsUsed._sum.amount ?? 0))} hint={`${formatNumber(-(usage7d._sum.amount ?? 0))} in the last 7 days`} icon={<Coins />} tone="amber" />
        <StatCard
          label="AI failures (24h)"
          value={formatNumber(failures24h)}
          hint={`${formatNumber(outstanding)} credits outstanding platform-wide`}
          icon={failures24h > 0 ? <ShieldAlert /> : <Activity />}
          tone={failures24h > 0 ? "rose" : "emerald"}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle>{bn ? "প্ল্যাটফর্ম অ্যাক্টিভিটি" : "Platform activity"}</CardTitle>
            <CardDescription>{bn ? "সব মার্চেন্টের কাস্টমার মেসেজ বনাম AI রিপ্লাই · গত ১৪ দিন" : "Customer messages vs AI replies, all merchants · last 14 days"}</CardDescription>
          </CardHeader>
          <CardContent>
            <TrendChart
              lang={lang}
              days={msgSeries.days}
              height={260}
              series={[
                { key: "customer", label: bn ? "কাস্টমার মেসেজ" : "Customer messages", color: "#338ced", values: msgSeries.customer },
                { key: "ai", label: bn ? "AI রিপ্লাই" : "AI replies", color: "#e24d8b", values: msgSeries.ai },
              ]}
            />
          </CardContent>
        </Card>
        <div className="grid gap-6">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>{bn ? "দৈনিক অর্ডার" : "Orders per day"}</CardTitle>
            </CardHeader>
            <CardContent>
              <TrendChart lang={lang} kind="bar" days={orderSeries.days} height={120} series={[{ key: "orders", label: bn ? "অর্ডার" : "Orders", color: "#22d3a6", values: orderSeries.orders }]} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>{bn ? "AI কমেন্ট রিপ্লাই" : "AI comment replies"}</CardTitle>
            </CardHeader>
            <CardContent>
              <TrendChart lang={lang} kind="bar" days={commentSeries.days} height={120} series={[{ key: "comments", label: bn ? "কমেন্ট" : "Comments", color: "#a78bff", values: commentSeries.comments }]} />
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Latest orders</CardTitle>
              <CardDescription>Across all workspaces</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/orders">
                All orders <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <Table>
            <TableBody>
              {recentOrders.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <p className="font-medium">#{o.orderNumber} · {o.customerName}</p>
                    <Link href={`/admin/workspaces/${o.workspace.id}`} className="text-xs text-primary hover:underline">
                      {o.workspace.name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <ChannelBadge type={o.channelType} />
                  </TableCell>
                  <TableCell>
                    <OrderStatusBadge status={o.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    <p className="font-semibold tabular-nums">{formatMoney(o.total)}</p>
                    <p className="text-xs text-muted-foreground">{timeAgo(o.createdAt)}</p>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Credit activity</CardTitle>
              <CardDescription>Latest ledger entries</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/credits">
                Audit log <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <Table>
            <TableBody>
              {recentTx.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>
                    <Link href={`/admin/workspaces/${t.workspace.id}`} className="font-medium hover:underline">
                      {t.workspace.name}
                    </Link>
                    <p className="max-w-[260px] truncate text-xs text-muted-foreground">{t.note ?? "—"}</p>
                  </TableCell>
                  <TableCell>
                    <CreditTxBadge type={t.type} />
                  </TableCell>
                  <TableCell className={`text-right font-semibold tabular-nums ${t.amount < 0 ? "text-rose-400" : "text-emerald-400"}`}>
                    {t.amount > 0 ? "+" : ""}
                    {formatNumber(t.amount)}
                    <p className="text-xs font-normal text-muted-foreground">{formatDateTime(t.createdAt)}</p>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>

      <Card className="mt-6 overflow-hidden">
        <CardHeader>
          <CardTitle>Top merchants by orders</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Workspace</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Conversations</TableHead>
                <TableHead className="text-right">Orders</TableHead>
                <TableHead className="text-right">Credits left</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {topWorkspaces.map((w) => (
                <TableRow key={w.id}>
                  <TableCell>
                    <Link href={`/admin/workspaces/${w.id}`} className="font-medium hover:underline">
                      {w.name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <WorkspaceStatusBadge status={w.status} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(w._count.conversations)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(w._count.orders)}</TableCell>
                  <TableCell className="text-right">
                    {w.freeCredits + w.paidCredits === 0 ? (
                      <Badge variant="destructive">0</Badge>
                    ) : (
                      <span className="tabular-nums">{formatNumber(w.freeCredits + w.paidCredits)}</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
