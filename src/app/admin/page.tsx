import Link from "next/link";
import { Activity, ArrowRight, Bot, Building2, CircleDollarSign, Coins, MessageCircle, ReceiptText, ShieldAlert, Users } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { dailyComments, dailyMessages, dailyOrders } from "@/lib/analytics";
import { getLang } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { TrendChart } from "@/components/charts/trend-chart";
import { prisma } from "@/lib/prisma";
import { formatMoney, formatNumber } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { AutoRefresh } from "@/components/shared/auto-refresh";
import { WorkspaceStatusBadge } from "@/components/shared/status-badges";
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
    topWorkspaces,
  ] = await Promise.all([
    prisma.workspace.count(),
    prisma.workspace.count({ where: { status: "SUSPENDED" } }),
    prisma.user.count(),
    prisma.conversation.count(),
    prisma.message.count({ where: { role: "AI" } }),
    prisma.message.count({ where: { role: "AI", createdAt: { gte: since24h } } }),
    prisma.order.count(),
    prisma.order.aggregate({ where: { status: "CONFIRMED" }, _sum: { total: true } }),
    prisma.creditTransaction.aggregate({ where: { type: "USAGE" }, _sum: { amount: true } }),
    prisma.workspace.aggregate({ _sum: { freeCredits: true, paidCredits: true } }),
    prisma.workspace.count({ where: { needsCreditTopUp: true } }),
    prisma.message.count({ where: { role: "SYSTEM", content: { startsWith: "AI reply failed" }, createdAt: { gte: since24h } } }),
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
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);
  const outstanding = (creditsBalance._sum.freeCredits ?? 0) + (creditsBalance._sum.paidCredits ?? 0);

  return (
    <div className="animate-fade-up">
      <AutoRefresh intervalMs={15000} />
      <PageHeader
        eyebrow={bn ? "সুপার অ্যাডমিন" : "Super Admin"}
        title={bn ? "প্ল্যাটফর্ম ওভারভিউ" : "Platform overview"}
        description={
          bn
            ? "OmniChat AI-এর সব মার্চেন্ট, কনভারসেশন, অর্ডার এবং ক্রেডিটের সারসংক্ষেপ।"
            : "Every merchant, conversation, order and credit across OmniChat AI."
        }
        actions={
          <Button asChild>
            <Link href="/admin/workspaces">
              {bn ? "ওয়ার্কস্পেস ম্যানেজ করুন" : "Manage workspaces"} <ArrowRight />
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={bn ? "ওয়ার্কস্পেস / মার্চেন্ট" : "Workspaces / merchants"}
          value={n(workspaces)}
          hint={bn ? `${n(suspended)} সাসপেন্ডেড · ${n(lowCredit)} টপ-আপ প্রয়োজন` : `${n(suspended)} suspended · ${n(lowCredit)} need top-up`}
          icon={<Building2 />}
        />
        <StatCard
          label={bn ? "ব্যবহারকারী" : "Users"}
          value={n(users)}
          hint={bn ? "মার্চেন্ট মালিক, স্টাফ ও অ্যাডমিন" : "Merchant owners, staff & admins"}
          icon={<Users />}
          tone="sky"
        />
        <StatCard
          label={bn ? "কনভারসেশন" : "Conversations"}
          value={n(conversations)}
          hint={bn ? "Messenger ও Instagram জুড়ে" : "Across Messenger & Instagram"}
          icon={<MessageCircle />}
          tone="violet"
        />
        <StatCard
          label={bn ? "AI মেসেজ পাঠানো হয়েছে" : "AI messages sent"}
          value={n(aiMessages)}
          hint={bn ? `গত ২৪ ঘণ্টায় ${n(aiMessages24h)}টি` : `${n(aiMessages24h)} in the last 24h`}
          icon={<Bot />}
          tone="brand"
        />
        <StatCard
          label={bn ? "মোট অর্ডার" : "Orders booked"}
          value={n(orders)}
          hint={bn ? "সব মার্চেন্ট ও সব চ্যানেল" : "All tenants, all channels"}
          icon={<ReceiptText />}
          tone="emerald"
        />
        <StatCard
          label={bn ? "মোট বিক্রয় মূল্য" : "Gross order value"}
          value={money(orderValue._sum.total ?? 0)}
          hint={bn ? "শুধু কনফার্মড অর্ডার" : "Confirmed orders"}
          icon={<CircleDollarSign />}
          tone="emerald"
        />
        <StatCard
          label={bn ? "ব্যবহৃত ক্রেডিট" : "Credits consumed"}
          value={n(-(creditsUsed._sum.amount ?? 0))}
          hint={bn ? `গত ৭ দিনে ${n(-(usage7d._sum.amount ?? 0))}টি` : `${n(-(usage7d._sum.amount ?? 0))} in the last 7 days`}
          icon={<Coins />}
          tone="amber"
        />
        <StatCard
          label={bn ? "AI ব্যর্থতা (২৪ ঘণ্টা)" : "AI failures (24h)"}
          value={n(failures24h)}
          hint={bn ? `প্ল্যাটফর্ম জুড়ে ${n(outstanding)} ক্রেডিট বাকি` : `${n(outstanding)} credits outstanding platform-wide`}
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

      <Card className="mt-6 overflow-hidden">
        <CardHeader>
          <CardTitle>{bn ? "অর্ডার অনুযায়ী শীর্ষ মার্চেন্ট" : "Top merchants by orders"}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{bn ? "ওয়ার্কস্পেস" : "Workspace"}</TableHead>
                <TableHead>{bn ? "স্ট্যাটাস" : "Status"}</TableHead>
                <TableHead className="text-right">{bn ? "কনভারসেশন" : "Conversations"}</TableHead>
                <TableHead className="text-right">{bn ? "অর্ডার" : "Orders"}</TableHead>
                <TableHead className="text-right">{bn ? "বাকি ক্রেডিট" : "Credits left"}</TableHead>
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
                    <WorkspaceStatusBadge status={w.status} lang={lang} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{n(w._count.conversations)}</TableCell>
                  <TableCell className="text-right tabular-nums">{n(w._count.orders)}</TableCell>
                  <TableCell className="text-right">
                    {w.freeCredits + w.paidCredits === 0 ? (
                      <Badge variant="destructive">{n(0)}</Badge>
                    ) : (
                      <span className="tabular-nums">{n(w.freeCredits + w.paidCredits)}</span>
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
