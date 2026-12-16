import Link from "next/link";
import {
  ArrowDownCircle,
  ArrowRight,
  ArrowUpCircle,
  Bot,
  Building2,
  Calculator,
  CalendarClock,
  Clock,
  Cloud,
  Database,
  ExternalLink,
  Headset,
  PiggyBank,
  ReceiptText,
  Wallet,
} from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { env } from "@/lib/env";
import { getLang } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { getSystemHealthSnapshot } from "@/lib/system-health";
import { financeTotals, maybeRunRenewalReminders, monthlyFixedCost, upcomingRenewals } from "@/lib/finance";
import { dayKeyOf, daysLeftText, daysLeftVariant, showDay } from "@/lib/finance-shared";
import { dashPeriodLabel, dashPrevName, dashRange, resolveDashPeriod } from "@/lib/dashboard-period";
import { dashboardSeries } from "@/lib/admin-dashboard";
import { TrendChart } from "@/components/charts/trend-chart";
import { MonthlyFinanceChart } from "@/components/admin/finance-charts";
import { DashboardPeriodFilter } from "@/components/admin/dashboard-period-filter";
import { prisma } from "@/lib/prisma";
import { formatMoney, formatNumber } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { AutoRefresh } from "@/components/shared/auto-refresh";
import { WorkspaceStatusBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const dynamic = "force-dynamic";
export const metadata = { title: "Platform overview" };

export default async function AdminOverviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireSuperAdmin();
  maybeRunRenewalReminders();
  const params = await searchParams;
  const period = resolveDashPeriod(params.view, params.at);
  const range = dashRange(period);
  const inRange = range.gte || range.lt ? range : undefined;
  const isAll = period.view === "all";

  const [
    workspaces,
    suspended,
    newWorkspaces,
    aiReplies,
    failures,
    orders,
    orderValue,
    totals,
    prevTotals,
    allTotals,
    fixed,
    series,
    renewals,
    pendingTopupsCount,
    pendingTopups,
    pendingSupportCount,
    pendingSupportThreads,
    lowCreditWorkspaces,
    topWorkspaces,
    systemHealth,
    lang,
  ] = await Promise.all([
    prisma.workspace.count(),
    prisma.workspace.count({ where: { status: "SUSPENDED" } }),
    prisma.workspace.count({ where: inRange ? { createdAt: inRange } : {} }),
    prisma.message.count({ where: { role: "AI", ...(inRange ? { createdAt: inRange } : {}) } }),
    prisma.message.count({ where: { role: "SYSTEM", content: { startsWith: "AI reply failed" }, ...(inRange ? { createdAt: inRange } : {}) } }),
    prisma.order.count({ where: inRange ? { createdAt: inRange } : {} }),
    prisma.order.aggregate({ where: { status: "CONFIRMED", ...(inRange ? { createdAt: inRange } : {}) }, _sum: { total: true } }),
    financeTotals(range),
    period.prev ? financeTotals(dashRange(period.prev)) : Promise.resolve(null),
    financeTotals({}),
    monthlyFixedCost(),
    dashboardSeries(period.bucket, period.keys),
    upcomingRenewals({ take: 5 }),
    prisma.creditTopupRequest.count({ where: { status: "PENDING" } }),
    prisma.creditTopupRequest.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "desc" },
      take: 4,
      select: {
        id: true,
        amountBdt: true,
        credits: true,
        transactionId: true,
        createdAt: true,
        workspace: { select: { name: true } },
      },
    }),
    prisma.supportThread.count({ where: { unreadByAdmin: { gt: 0 } } }),
    prisma.supportThread.findMany({
      where: { needsAdmin: true },
      orderBy: { lastMessageAt: "desc" },
      take: 4,
      select: {
        id: true,
        handoverReason: true,
        unreadByAdmin: true,
        workspace: { select: { name: true } },
      },
    }),
    prisma.workspace.findMany({
      where: { OR: [{ needsCreditTopUp: true }, { freeCredits: { lte: 20 }, paidCredits: 0 }] },
      orderBy: [{ freeCredits: "asc" }, { paidCredits: "asc" }],
      take: 4,
      select: { id: true, name: true, freeCredits: true, paidCredits: true },
    }),
    prisma.workspace.findMany({
      take: 5,
      orderBy: { orders: { _count: "desc" } },
      select: { id: true, name: true, status: true, freeCredits: true, paidCredits: true, _count: { select: { orders: true, conversations: true } } },
    }),
    getSystemHealthSnapshot(),
    getLang(),
  ]);

  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);
  const fmtMb = (bytes: number) => localDigits((bytes / (1024 * 1024)).toFixed(1), lang);
  const periodLabel = dashPeriodLabel(period.view, period.at, lang);
  const prevName = dashPrevName(period.view, bn);
  const today = dayKeyOf();

  // "12% more than last month"; nothing to compare with for "all".
  const change = (now: number, before: number | undefined) => {
    if (before === undefined) return undefined;
    if (before === 0) return now === 0 ? (bn ? `${prevName} তুলনায় একই (শূন্য)` : `Zero, same as ${prevName}`) : bn ? `${prevName} হিসাবে কিছু ছিল না` : `Nothing ${prevName}`;
    const pct = Math.round(((now - before) / before) * 100);
    if (pct === 0) return bn ? `${prevName} সমান (${money(before)})` : `Same as ${prevName} (${money(before)})`;
    return bn
      ? `${prevName} চেয়ে ${n(Math.abs(pct))}% ${pct > 0 ? "বেশি" : "কম"} (${money(before)})`
      : `${Math.abs(pct)}% ${pct > 0 ? "more" : "less"} than ${prevName} (${money(before)})`;
  };
  const chartScope =
    period.view === "day"
      ? bn
        ? `${periodLabel} পর্যন্ত ১৪ দিন`
        : `14 days up to ${periodLabel}`
      : period.view === "all"
        ? bn
          ? "শেষ ১২ মাস, মাস অনুযায়ী"
          : "Last 12 months, by month"
        : period.bucket === "day"
          ? bn
            ? `${periodLabel}, দিন অনুযায়ী`
            : `${periodLabel}, by day`
          : bn
            ? `${periodLabel}, মাস অনুযায়ী`
            : `${periodLabel}, by month`;

  return (
    <div className="animate-fade-up space-y-6">
      {!env.pusherEnabled && <AutoRefresh intervalMs={15000} />}
      <PageHeader
        eyebrow={bn ? "সুপার অ্যাডমিন" : "Super Admin"}
        title={bn ? "প্ল্যাটফর্ম ওভারভিউ" : "Platform overview"}
        description={
          bn
            ? "আয়-খরচ, রিনিউ, সাপোর্ট, AI কার্যক্রম এবং সিস্টেম হেলথ এক নজরে।"
            : "Money in and out, renewals, support, AI activity and system health at a glance."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {pendingTopupsCount > 0 && (
              <Button asChild variant="outline" className="border-amber-400/40 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20">
                <Link href="/admin/topups">
                  <Clock className="h-4 w-4" />
                  {bn ? `পেন্ডিং টপ-আপ (${n(pendingTopupsCount)})` : `Pending top-ups (${n(pendingTopupsCount)})`}
                </Link>
              </Button>
            )}
            {pendingSupportCount > 0 && (
              <Button asChild variant="outline" className="border-rose-400/40 bg-rose-400/10 text-rose-200 hover:bg-rose-400/20">
                <Link href="/admin/support">
                  <Headset className="h-4 w-4" />
                  {bn ? `সাপোর্ট চ্যাট (${n(pendingSupportCount)})` : `Support (${n(pendingSupportCount)})`}
                </Link>
              </Button>
            )}
            <DashboardPeriodFilter view={period.view} at={period.at} today={today} lang={lang} />
          </div>
        }
      />

      <div>
        {/* 1. Every number for the chosen period */}
        <div className="space-y-2.5 sm:space-y-6">
          <StatGrid cols={4} className="sm:gap-6">
            <StatCard
              label={bn ? "আয়" : "Income"}
              value={money(totals.income)}
              hint={change(totals.income, prevTotals?.income) ?? (bn ? `টপ-আপ ${money(totals.topups)} · অন্যান্য ${money(totals.otherIncome)}` : `Top-ups ${money(totals.topups)} · other ${money(totals.otherIncome)}`)}
              icon={<ArrowDownCircle />}
              tone="emerald"
            />
            <StatCard
              label={bn ? "খরচ" : "Spending"}
              value={money(totals.expense)}
              hint={change(totals.expense, prevTotals?.expense) ?? (bn ? `নিয়মিত খরচ মাসে প্রায় ${money(fixed.perMonth)}` : `Recurring ≈ ${money(fixed.perMonth)} / month`)}
              icon={<ArrowUpCircle />}
              tone="rose"
            />
            <StatCard
              label={totals.profit >= 0 ? (bn ? "লাভ" : "Profit") : bn ? "লোকসান" : "Loss"}
              value={money(Math.abs(totals.profit))}
              hint={
                totals.income > 0
                  ? bn
                    ? `প্রতি ১০০ টাকা আয়ে ${money(Math.round((totals.expense / totals.income) * 100))} খরচ`
                    : `${money(Math.round((totals.expense / totals.income) * 100))} spent per ৳100 earned`
                  : bn
                    ? "এই সময়ে কোনো আয় নেই"
                    : "No income in this period"
              }
              icon={<PiggyBank />}
              tone={totals.profit >= 0 ? "brand" : "amber"}
            />
            {isAll ? (
              <StatCard
                label={bn ? "নিয়মিত খরচ / মাস" : "Recurring cost / month"}
                value={money(fixed.perMonth)}
                hint={bn ? `${n(fixed.items)}টা রিনিউ হওয়া খরচ থেকে হিসাব` : `From ${fixed.items} renewing costs`}
                icon={<Calculator />}
                tone="violet"
              />
            ) : (
              <StatCard
                label={allTotals.profit >= 0 ? (bn ? "শুরু থেকে মোট লাভ" : "Total profit to date") : bn ? "শুরু থেকে মোট লোকসান" : "Total loss to date"}
                value={money(Math.abs(allTotals.profit))}
                hint={bn ? `আয় ${money(allTotals.income)} · খরচ ${money(allTotals.expense)}` : `In ${money(allTotals.income)} · out ${money(allTotals.expense)}`}
                icon={<Calculator />}
                tone="violet"
              />
            )}
          </StatGrid>
          <StatGrid cols={4} className="sm:gap-6">
            <StatCard
              label={bn ? "টপ-আপ" : "Top-ups"}
              value={money(totals.topups)}
              hint={bn ? `${n(totals.topupCount)}টি অ্যাপ্রুভড · এখন ${n(pendingTopupsCount)}টি পেন্ডিং` : `${n(totals.topupCount)} approved · ${n(pendingTopupsCount)} pending now`}
              icon={<Wallet />}
              tone="sky"
            />
            <StatCard
              label={bn ? "AI রিপ্লাই" : "AI replies"}
              value={n(aiReplies)}
              hint={bn ? `এরর ${n(failures)}টি` : `${n(failures)} errors`}
              icon={<Bot />}
              tone="brand"
            />
            <StatCard
              label={bn ? "মার্চেন্ট অর্ডার" : "Merchant orders"}
              value={n(orders)}
              hint={bn ? `কনফার্মড বিক্রয় ${money(orderValue._sum.total ?? 0)}` : `Confirmed GMV ${money(orderValue._sum.total ?? 0)}`}
              icon={<ReceiptText />}
              tone="violet"
            />
            <StatCard
              label={bn ? "ওয়ার্কস্পেস / মার্চেন্ট" : "Workspaces / merchants"}
              value={n(workspaces)}
              hint={
                isAll
                  ? bn
                    ? `${n(suspended)} সাসপেন্ডেড · ${n(lowCreditWorkspaces.length)} কম ক্রেডিট`
                    : `${n(suspended)} suspended · ${n(lowCreditWorkspaces.length)} low credit`
                  : bn
                    ? `এই সময়ে নতুন ${n(newWorkspaces)} · ${n(suspended)} সাসপেন্ডেড`
                    : `${n(newWorkspaces)} new in this period · ${n(suspended)} suspended`
              }
              icon={<Building2 />}
              tone="emerald"
            />
          </StatGrid>
        </div>
      </div>

      {/* 2. Charts on the left, what must not be missed on the right */}
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-6 xl:col-span-2">
          <Card>
            <CardHeader className="flex-row items-start justify-between space-y-0 pb-2">
              <div>
                <CardTitle>{bn ? "আয় বনাম খরচ" : "Income vs spending"}</CardTitle>
                <CardDescription>{chartScope}</CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/admin/finance">
                  {bn ? "পুরো হিসাব" : "Full finance"} <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              <MonthlyFinanceChart lang={lang} height={200} keys={series.keys} income={series.income} expense={series.expense} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle>{bn ? "প্ল্যাটফর্ম অ্যাক্টিভিটি" : "Platform activity"}</CardTitle>
              <CardDescription>{bn ? `সব মার্চেন্টের কাস্টমার মেসেজ বনাম AI রিপ্লাই · ${chartScope}` : `Customer messages vs AI replies, all merchants · ${chartScope}`}</CardDescription>
            </CardHeader>
            <CardContent>
              <TrendChart
                lang={lang}
                days={series.keys}
                height={230}
                series={[
                  { key: "customer", label: bn ? "কাস্টমার মেসেজ" : "Customer messages", color: "#338ced", values: series.customer },
                  { key: "ai", label: bn ? "AI রিপ্লাই" : "AI replies", color: "#e24d8b", values: series.ai },
                ]}
              />
            </CardContent>
          </Card>

          <div className="grid gap-6 sm:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>{bn ? "অর্ডার" : "Orders"}</CardTitle>
              </CardHeader>
              <CardContent>
                <TrendChart lang={lang} kind="bar" days={series.keys} height={130} series={[{ key: "orders", label: bn ? "অর্ডার" : "Orders", color: "#22d3a6", values: series.orders }]} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>{bn ? "AI কমেন্ট রিপ্লাই" : "AI comment replies"}</CardTitle>
              </CardHeader>
              <CardContent>
                <TrendChart lang={lang} kind="bar" days={series.keys} height={130} series={[{ key: "comments", label: bn ? "কমেন্ট" : "Comments", color: "#a78bff", values: series.comments }]} />
              </CardContent>
            </Card>
          </div>

          <Card className="flex-1 overflow-hidden">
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

        <div className="flex min-w-0 flex-col gap-6">
        <Card className="overflow-hidden">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-4 w-4 text-amber-400" />
                {bn ? "পেন্ডিং টপ-আপ রিকোয়েস্ট" : "Pending top-up requests"}
              </CardTitle>
              <CardDescription>{bn ? "যাচাই করে অ্যাপ্রুভ বা বাতিল করুন" : "Verify TrxID and approve or reject"}</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/topups">
                {bn ? "সব দেখুন" : "View all"} <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {pendingTopups.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-muted-foreground">
                {bn ? "কোনো পেন্ডিং টপ-আপ রিকোয়েস্ট নেই।" : "No pending top-up requests."}
              </p>
            ) : (
              <div className="space-y-2">
                {pendingTopups.map((req) => (
                  <Link
                    key={req.id}
                    href="/admin/topups"
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 transition-colors hover:bg-white/[0.05]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">{req.workspace.name}</p>
                      <p className="font-mono text-[11px] text-pink-300">TrxID: {req.transactionId}</p>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className="text-sm font-semibold text-white">{money(req.amountBdt)}</p>
                      <p className="text-[11px] text-emerald-400">+{n(req.credits)} {bn ? "ক্রেডিট" : "credits"}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <Card className="overflow-hidden">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarClock className="h-4 w-4 text-sky-400" />
                {bn ? "সামনের রিনিউ" : "Upcoming renewals"}
              </CardTitle>
              <CardDescription>{bn ? "ডোমেইন, হোস্টিং ইত্যাদি" : "Domains, hosting and the like"}</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/finance">
                {bn ? "সব" : "All"} <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {renewals.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-muted-foreground">
                {bn ? "কোনো রিনিউ বাকি নেই।" : "Nothing to renew."}
              </p>
            ) : (
              <div className="space-y-2">
                {renewals.map((r) => (
                  <Link
                    key={r.id}
                    href="/admin/finance"
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 transition-colors hover:bg-white/[0.05]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">{r.title}</p>
                      <p className="text-[11px] tabular-nums text-slate-400">
                        {showDay(r.renewsAt, lang)} · {money(r.amountBdt)}
                      </p>
                    </div>
                    <Badge variant={daysLeftVariant(r.daysLeft)} className="shrink-0 text-[10px]">
                      {daysLeftText(r.daysLeft, bn, n)}
                    </Badge>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Headset className="h-4 w-4 text-sky-400" />
                {bn ? "সাপোর্ট ও কম ক্রেডিট সতর্কতা" : "Support & low-credit alerts"}
              </CardTitle>
              <CardDescription>{bn ? "হ্যান্ডওভার করা চ্যাট ও কম ক্রেডিট মার্চেন্ট" : "Handed-over chats and low-balance shops"}</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/support">
                {bn ? "সাপোর্ট চ্যাট" : "Support"} <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {pendingSupportThreads.length === 0 && lowCreditWorkspaces.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-muted-foreground">
                {bn ? "এই মুহূর্তে কোনো সতর্কতা নেই।" : "No pending alerts right now."}
              </p>
            ) : (
              <>
                {pendingSupportThreads.map((s) => (
                  <Link
                    key={s.id}
                    href={`/admin/support?t=${s.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/20 bg-rose-500/5 px-3 py-2 transition-colors hover:bg-rose-500/10"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">{s.workspace.name}</p>
                      <p className="truncate text-[11px] text-slate-300">{s.handoverReason ?? (bn ? "সাপোর্ট প্রয়োজন" : "Needs support")}</p>
                    </div>
                    <Badge variant={s.unreadByAdmin > 0 ? "destructive" : "warning"}>
                      {s.unreadByAdmin > 0 ? `${n(s.unreadByAdmin)} ${bn ? "নতুন" : "new"}` : bn ? "অ্যাডমিন" : "Admin"}
                    </Badge>
                  </Link>
                ))}
                {lowCreditWorkspaces.map((w) => {
                  const total = w.freeCredits + w.paidCredits;
                  return (
                    <Link
                      key={w.id}
                      href={`/admin/workspaces/${w.id}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 transition-colors hover:bg-white/[0.05]"
                    >
                      <span className="truncate text-sm font-medium text-white">{w.name}</span>
                      <Badge variant={total === 0 ? "destructive" : "warning"}>
                        {n(total)} {bn ? "ক্রেডিট বাকি" : "credits left"}
                      </Badge>
                    </Link>
                  );
                })}
              </>
            )}
          </CardContent>
        </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <Bot className="h-4 w-4 text-emerald-400" />
                  {bn ? "AI অবস্থা" : "AI status"}
                </span>
                <Badge variant={systemHealth.ai.configured ? "success" : "destructive"}>
                  {systemHealth.ai.provider === "gemini" ? "Gemini" : "OpenAI"}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-xl font-bold text-white tabular-nums">{localDigits(formatNumber(systemHealth.ai.replies24h), lang)}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {bn ? "AI রিপ্লাই, ২৪ ঘণ্টায়" : "AI replies, 24h"} · {localDigits(formatNumber(systemHealth.ai.replies30d), lang)}{" "}
                  {bn ? "৩০ দিনে" : "in 30 days"}
                </span>
              </div>
              <Link
                href="/admin/ai-keys"
                className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-[11px] transition hover:bg-white/[0.05]"
              >
                <span className="text-slate-300">
                  {systemHealth.ai.keys.enabled === 0
                    ? bn
                      ? "শুধু .env key চলছে"
                      : "Only the .env key is in use"
                    : bn
                      ? `AI key: ${localDigits(systemHealth.ai.keys.active, lang)}/${localDigits(systemHealth.ai.keys.enabled, lang)} চালু · টেক্সট ${localDigits(systemHealth.ai.keys.textReady, lang)} · মিডিয়া ${localDigits(systemHealth.ai.keys.mediaReady, lang)}`
                      : `AI keys: ${systemHealth.ai.keys.active}/${systemHealth.ai.keys.enabled} active · text ${systemHealth.ai.keys.textReady} · media ${systemHealth.ai.keys.mediaReady}`}
                </span>
                {(systemHealth.ai.keys.limited > 0 || systemHealth.ai.keys.invalid > 0) && (
                  <Badge variant={systemHealth.ai.keys.invalid > 0 ? "destructive" : "warning"} className="text-[10px]">
                    {bn
                      ? `${localDigits(systemHealth.ai.keys.limited + systemHealth.ai.keys.invalid, lang)}টা বন্ধ`
                      : `${systemHealth.ai.keys.limited + systemHealth.ai.keys.invalid} resting`}
                  </Badge>
                )}
              </Link>
              <div className="flex items-center justify-between border-t border-white/[0.06] pt-2 text-[11px]">
                <span className="truncate font-mono text-slate-400">{systemHealth.ai.model}</span>
                <a href={systemHealth.ai.billingUrl} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 font-medium text-[#7db4ff] hover:underline">
                  {bn ? "অফিসিয়াল বিলিং" : "AI Billing"} <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <Database className="h-4 w-4 text-sky-400" />
                  {bn ? "ডাটাবেজ স্টোরেজ" : "Database storage"}
                </span>
                {systemHealth.database.ok && (
                  <Badge variant={systemHealth.database.usedPercent > 80 ? "destructive" : "muted"}>
                    {localDigits(systemHealth.database.usedPercent, lang)}%
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {systemHealth.database.ok ? (
                <>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-xl font-bold text-white tabular-nums">{fmtMb(systemHealth.database.usedBytes)} MB</span>
                    <span className="text-xs text-muted-foreground tabular-nums">/ {fmtMb(systemHealth.database.limitBytes)} MB</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-500" style={{ width: `${Math.min(100, Math.max(2, systemHealth.database.usedPercent))}%` }} />
                  </div>
                  <p className="text-xs text-slate-400">
                    {bn
                      ? `বাকি: ${fmtMb(Math.max(0, systemHealth.database.limitBytes - systemHealth.database.usedBytes))} MB`
                      : `Remaining: ${fmtMb(Math.max(0, systemHealth.database.limitBytes - systemHealth.database.usedBytes))} MB`}
                  </p>
                </>
              ) : (
                <p className="text-xs text-rose-400">{systemHealth.database.error}</p>
              )}
            </CardContent>
          </Card>

          <Card className="flex-1">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <Cloud className="h-4 w-4 text-violet-400" />
                  {bn ? "Cloudinary কোটা" : "Cloudinary quota"}
                </span>
                {systemHealth.cloudinary.ok && <Badge variant="brand">{systemHealth.cloudinary.plan}</Badge>}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {systemHealth.cloudinary.ok ? (
                <>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-xl font-bold text-white tabular-nums">{fmtMb(systemHealth.cloudinary.storageUsedBytes ?? 0)} MB</span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {systemHealth.cloudinary.creditsUsed ?? 0} / {systemHealth.cloudinary.creditsLimit ?? 0} {bn ? "ক্রেডিট" : "credits"}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500" style={{ width: `${Math.min(100, Math.max(2, systemHealth.cloudinary.creditsUsedPercent ?? 0))}%` }} />
                  </div>
                  <p className="text-xs text-slate-400">
                    {bn ? `ব্যান্ডউইথ: ${fmtMb(systemHealth.cloudinary.bandwidthUsedBytes ?? 0)} MB` : `Bandwidth: ${fmtMb(systemHealth.cloudinary.bandwidthUsedBytes ?? 0)} MB`}
                  </p>
                </>
              ) : (
                <p className="text-xs text-amber-300">{systemHealth.cloudinary.error}</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
