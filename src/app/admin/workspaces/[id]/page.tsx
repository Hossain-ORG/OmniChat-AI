import { AdminChannelRemove } from "@/components/admin/admin-channel-remove";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Ban, Bot, CheckCircle2, Coins, MessageCircle, Package, Phone, ReceiptText, XCircle } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { getLang, pageTitle } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { formatDateTime, formatMoney, formatNumber, initials, timeAgo, truncate, cn } from "@/lib/utils";
import { MARKDOWN_PROSE_CLASSES, markdownToHtml } from "@/lib/markdown";
import { computeWorkspaceHealth, getBusinessTypeLabel } from "@/lib/workspace-health";
import { idSchema } from "@/lib/validations/common";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { ChannelBadge, CreditTxBadge, OrderStatusBadge, WorkspaceStatusBadge } from "@/components/shared/status-badges";
import { WorkspaceHeaderActions } from "@/components/admin/workspace-actions";
import { ModeratorLimitForm } from "@/components/admin/moderator-limit-form";
import { freePlanModeratorLimit, moderatorSeatsUsed } from "@/lib/team";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TABLE_PAGE_SIZE as PAGE_SIZE } from "@/lib/pagination";

export const generateMetadata = pageTitle("Workspace details", "ওয়ার্কস্পেসের বিস্তারিত");

export default async function AdminWorkspaceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireSuperAdmin();
  const parsedId = idSchema.safeParse((await params).id);
  if (!parsedId.success) notFound();

  const sp = await searchParams;
  const getParam = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]);
  const pPage = Math.max(1, Number.parseInt(getParam("pPage") ?? "1", 10) || 1);
  const cPage = Math.max(1, Number.parseInt(getParam("cPage") ?? "1", 10) || 1);
  const tabParam = getParam("tab");
  const activeTab = tabParam === "products" || tabParam === "credits" ? tabParam : "overview";

  const workspace = await prisma.workspace.findUnique({
    where: { id: parsedId.data },
    include: {
      memberships: { include: { user: { select: { id: true, name: true, email: true, image: true, lastLoginAt: true, googleId: true } } } },
      channels: { include: { _count: { select: { conversations: true } } } },
      _count: { select: { products: true, services: true, creatorPostResources: true, orders: true, bookings: true, comments: true, conversations: true } },
    },
  });
  if (!workspace) notFound();

  const [products, transactions, txTotal, aiReplies, revenue, usage, lang, seatsUsed, planModerators] = await Promise.all([
    prisma.product.findMany({
      where: { workspaceId: workspace.id },
      orderBy: { createdAt: "desc" },
      skip: (pPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.creditTransaction.findMany({
      where: { workspaceId: workspace.id },
      orderBy: { createdAt: "desc" },
      skip: (cPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { actor: { select: { name: true } } },
    }),
    prisma.creditTransaction.count({ where: { workspaceId: workspace.id } }),
    prisma.message.count({ where: { workspaceId: workspace.id, role: "AI" } }),
    prisma.order.aggregate({ where: { workspaceId: workspace.id, status: "CONFIRMED" }, _sum: { total: true } }),
    prisma.creditTransaction.aggregate({ where: { workspaceId: workspace.id, type: "USAGE" }, _sum: { amount: true } }),
    getLang(),
    moderatorSeatsUsed(workspace.id),
    freePlanModeratorLimit(),
  ]);
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number, currency?: string) => localDigits(formatMoney(v, currency), lang);

  const credits = workspace.freeCredits + workspace.paidCredits;
  const isCreator = workspace.businessType === "CONTENT_CREATOR";
  const health = computeWorkspaceHealth({
    businessType: workspace.businessType,
    onboardingCompleted: workspace.onboardingCompleted,
    businessDescription: workspace.businessDescription,
    logoUrl: workspace.logoUrl,
    paymentPolicy: workspace.paymentPolicy,
    supportPhone: workspace.supportPhone,
    aiEnabled: workspace.aiEnabled,
    commentPublicReply: workspace.commentPublicReply,
    commentInboxMessage: workspace.commentInboxMessage,
    channels: workspace.channels,
    counts: {
      products: workspace._count.products,
      services: workspace._count.services,
      creatorPostResources: workspace._count.creatorPostResources,
    },
  });

  return (
    <div className="animate-fade-up">
      <Button asChild variant="ghost" size="sm" className="mb-3 -ml-2">
        <Link href="/admin/workspaces">
          <ArrowLeft /> {bn ? "সব ওয়ার্কস্পেস" : "All workspaces"}
        </Link>
      </Button>
      <PageHeader
        eyebrow={
          <span className="flex items-center gap-2">
            {bn ? "ওয়ার্কস্পেস" : "Workspace"} <WorkspaceStatusBadge status={workspace.status} lang={lang} />
          </span>
        }
        title={workspace.name}
        description={
          bn
            ? `/${workspace.slug} · তৈরি হয়েছে ${formatDateTime(workspace.createdAt)} · উইজেট কী ${workspace.publicKey}`
            : `/${workspace.slug} · created ${formatDateTime(workspace.createdAt)} · widget key ${workspace.publicKey}`
        }
        actions={
          <WorkspaceHeaderActions
            workspace={{ id: workspace.id, name: workspace.name, status: workspace.status, freeCredits: workspace.freeCredits, paidCredits: workspace.paidCredits }}
            lang={lang}
          />
        }
      />

      {workspace.status === "SUSPENDED" && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          <Ban className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {bn ? "সাসপেন্ড করা হয়েছে" : "Suspended"} {workspace.suspendedAt ? timeAgo(workspace.suspendedAt) : ""}
            {workspace.suspendedReason ? ` — ${workspace.suspendedReason}` : ""}
          </span>
        </div>
      )}

      <StatGrid cols={4}>
        <StatCard
          label={bn ? "বাকি ক্রেডিট" : "Credits remaining"}
          value={<span className={credits === 0 ? "text-rose-400" : undefined}>{n(credits)}</span>}
          hint={bn ? `${n(workspace.freeCredits)} ফ্রি · ${n(workspace.paidCredits)} পেইড` : `${n(workspace.freeCredits)} free · ${n(workspace.paidCredits)} paid`}
          icon={<Coins />}
          tone={credits === 0 ? "rose" : "amber"}
        />
        <StatCard
          label={bn ? "AI রিপ্লাই" : "AI replies"}
          value={n(aiReplies)}
          hint={bn ? `${n(-(usage._sum.amount ?? 0))} ক্রেডিট ব্যবহৃত` : `${n(-(usage._sum.amount ?? 0))} credits consumed`}
          icon={<Bot />}
          tone="violet"
        />
        <StatCard
          label={isCreator ? (bn ? "পোস্ট রিসোর্স" : "Post resources") : bn ? "অর্ডার / বুকিং" : "Orders / Bookings"}
          value={n(isCreator ? workspace._count.creatorPostResources : workspace._count.orders + workspace._count.bookings)}
          hint={
            isCreator
              ? bn ? `${n(workspace._count.comments)} কমেন্ট` : `${n(workspace._count.comments)} comments`
              : bn
                ? `${money(revenue._sum.total ?? 0, workspace.currency)} অর্ডার মূল্য · ${n(workspace._count.bookings)} বুকিং`
                : `${money(revenue._sum.total ?? 0, workspace.currency)} order value · ${n(workspace._count.bookings)} bookings`
          }
          icon={<ReceiptText />}
          tone="emerald"
        />
        <StatCard
          label={bn ? "কনভারসেশন" : "Conversations"}
          value={n(workspace._count.conversations)}
          hint={
            isCreator
              ? bn ? `${n(workspace._count.creatorPostResources)}টি পোস্ট রিসোর্স` : `${n(workspace._count.creatorPostResources)} post resources`
              : bn
                ? `${n(workspace._count.products)} প্রোডাক্ট · ${n(workspace._count.services)} সার্ভিস`
                : `${n(workspace._count.products)} products · ${n(workspace._count.services)} services`
          }
          icon={<MessageCircle />}
          tone="sky"
        />
      </StatGrid>

      <Tabs defaultValue={activeTab} className="mt-6">
        <TabsList className="flex-wrap">
          <TabsTrigger value="overview">{bn ? "ওভারভিউ" : "Overview"}</TabsTrigger>
          <TabsTrigger value="products">{bn ? "প্রোডাক্ট" : "Products"}</TabsTrigger>
          <TabsTrigger value="credits">{bn ? "ক্রেডিট লগ" : "Credit log"}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="grid gap-6 lg:grid-cols-2">
          <Card className="lg:col-span-2">
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-3">
              <div>
                <CardTitle>{bn ? "প্রোফাইল ও সেটআপ অগ্রগতি" : "Profile & Setup Completion"}</CardTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {bn
                    ? `${getBusinessTypeLabel(workspace.businessType, true)} · ${n(health.completedCount)}/${n(health.totalCount)} ধাপ সম্পন্ন`
                    : `${getBusinessTypeLabel(workspace.businessType, false)} · ${health.completedCount}/${health.totalCount} required steps done`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={health.hasFacebook ? "success" : "destructive"}>
                  {health.hasFacebook ? (bn ? "Facebook কানেক্টেড" : "Facebook Connected") : bn ? "Facebook কানেক্ট নেই" : "Facebook Not Connected"}
                </Badge>
                <Badge variant={health.hasInstagram ? "success" : "muted"}>
                  {health.hasInstagram ? (bn ? "Instagram কানেক্টেড" : "Instagram Connected") : bn ? "Instagram কানেক্ট নেই" : "Instagram Not Connected"}
                </Badge>
                <Badge variant={health.percent >= 80 ? "success" : health.percent >= 50 ? "warning" : "destructive"}>
                  {n(health.percent)}%
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#1f5bff] via-[#9b1cff] to-[#22d3a6] transition-all"
                  style={{ width: `${health.percent}%` }}
                />
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {health.items.map((item) => (
                  <div
                    key={item.key}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                      item.done
                        ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-200"
                        : "border-white/[0.08] bg-white/[0.02] text-slate-300"
                    }`}
                  >
                    {item.done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0 text-amber-400/80" />
                    )}
                    <span className="truncate">
                      {bn ? item.labelBn : item.labelEn}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{bn ? "মালিক ও যোগাযোগ তথ্য" : "Owner & Contact"}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {workspace.memberships.map((m) => (
                <div key={m.id} className="flex items-center gap-3">
                  <Avatar>
                    {m.user.image && <AvatarImage src={m.user.image} alt="" referrerPolicy="no-referrer" />}
                    <AvatarFallback>{initials(m.user.name)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{m.user.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {m.user.email} · {bn ? "শেষ লগইন" : "last login"} {m.user.lastLoginAt ? timeAgo(m.user.lastLoginAt) : bn ? "কখনোই না" : "never"}
                    </p>
                  </div>
                  {m.user.googleId && <Badge variant="muted">Google</Badge>}
                  <Badge variant="brand">{m.role}</Badge>
                </div>
              ))}
              <ModeratorLimitForm workspaceId={workspace.id} current={workspace.maxModerators} used={seatsUsed} planDefault={planModerators} lang={lang} />
              {workspace.supportPhone && (
                <div className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-xs text-slate-200">
                  <Phone className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{bn ? "সাপোর্ট নম্বর:" : "Support phone:"}</span>
                  <span className="font-mono font-medium">{workspace.supportPhone}</span>
                </div>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{bn ? "চ্যানেল" : "Channels"}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {workspace.channels.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <ChannelBadge type={c.type} />
                    <span className="text-sm">{c.name}</span>
                    {c.externalId && <span className="text-[11px] text-muted-foreground">ID {c.externalId}</span>}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    {n(c._count.conversations)} {bn ? "চ্যাট" : "chats"}
                    <Badge variant={c.isActive ? "success" : "muted"}>{c.isActive ? (bn ? "সক্রিয়" : "Active") : (bn ? "বন্ধ" : "Off")}</Badge>
                    {c.type !== "WEB" && <AdminChannelRemove channelId={c.id} name={c.name} lang={lang} />}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>{isCreator ? (bn ? "ক্রিয়েটর প্রোফাইল" : "Creator profile") : bn ? "বিজনেস প্রোফাইল" : "Business profile"}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{bn ? "প্রোফাইলের ধরন" : "Profile type"}</p>
                <p>{getBusinessTypeLabel(workspace.businessType, bn)}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{bn ? "ভাষা" : "Language"}</p>
                <p>{workspace.language}</p>
              </div>
              {!isCreator && (
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{bn ? "ডেলিভারি চার্জ" : "Delivery charges"}</p>
                  <p>
                    {bn ? "ঢাকার ভেতরে" : "Inside Dhaka"} {money(workspace.deliveryChargeInsideDhaka)} · {bn ? "বাইরে" : "Outside"}{" "}
                    {money(workspace.deliveryChargeOutsideDhaka)}
                  </p>
                </div>
              )}
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{bn ? "AI অটো-রিপ্লাই" : "AI auto-reply"}</p>
                <p>{workspace.aiEnabled ? (bn ? "চালু" : "Enabled") : (bn ? "মার্চেন্ট কর্তৃক বন্ধ" : "Disabled by merchant")}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{bn ? "কমেন্ট রিপ্লাই" : "Comment reply"}</p>
                <p>
                  {bn
                    ? `পাবলিক: ${workspace.commentPublicReply ? "চালু" : "বন্ধ"} · ইনবক্স: ${workspace.commentInboxMessage ? "চালু" : "বন্ধ"}`
                    : `Public: ${workspace.commentPublicReply ? "On" : "Off"} · Inbox: ${workspace.commentInboxMessage ? "On" : "Off"}`}
                </p>
              </div>
              {!isCreator && (
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{bn ? "পেমেন্ট পলিসি" : "Payment policy"}</p>
                  <p className="line-clamp-2 text-slate-300">{workspace.paymentPolicy ?? "—"}</p>
                </div>
              )}
              <div className="sm:col-span-2">
                <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">{bn ? "বিবরণ" : "Description"}</p>
                {workspace.businessDescription?.trim() ? (
                  <div
                    className={cn("text-sm leading-relaxed text-slate-300", ...MARKDOWN_PROSE_CLASSES)}
                    dangerouslySetInnerHTML={{ __html: markdownToHtml(workspace.businessDescription) }}
                  />
                ) : (
                  <p className="text-slate-300">—</p>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="products">
          <Card className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{bn ? "প্রোডাক্ট" : "Product"}</TableHead>
                  <TableHead className="text-right">{bn ? "দাম" : "Price"}</TableHead>
                  <TableHead className="text-right">{bn ? "স্টক" : "Stock"}</TableHead>
                  <TableHead>{bn ? "স্ট্যাটাস" : "Status"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="flex items-center gap-2">
                      <Package className="h-4 w-4 text-muted-foreground" /> {p.title}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{money(p.price, workspace.currency)}</TableCell>
                    <TableCell className="text-right tabular-nums">{n(p.stock)}</TableCell>
                    <TableCell>
                      <Badge variant={p.isActive ? "success" : "muted"}>{p.isActive ? (bn ? "সক্রিয়" : "Active") : (bn ? "লুকানো" : "Hidden")}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
                {products.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                      {bn ? "কোনো প্রোডাক্ট নেই" : "No products"}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <Pagination
              page={pPage}
              pageSize={PAGE_SIZE}
              total={workspace._count.products}
              basePath={`/admin/workspaces/${workspace.id}`}
              params={{ tab: "products", ...(cPage > 1 ? { cPage: String(cPage) } : {}) }}
              pageParam="pPage"
              lang={lang}
            />
          </Card>
        </TabsContent>

        <TabsContent value="credits">
          <Card className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{bn ? "সময়" : "When"}</TableHead>
                  <TableHead>{bn ? "ধরন" : "Type"}</TableHead>
                  <TableHead>{bn ? "বাকেট" : "Bucket"}</TableHead>
                  <TableHead>{bn ? "নোট" : "Note"}</TableHead>
                  <TableHead>{bn ? "কে করেছেন" : "By"}</TableHead>
                  <TableHead className="text-right">{bn ? "পরিমাণ" : "Amount"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(t.createdAt)}</TableCell>
                    <TableCell>
                      <CreditTxBadge type={t.type} lang={lang} />
                    </TableCell>
                    <TableCell className="text-xs">{t.bucket}</TableCell>
                    <TableCell className="max-w-[280px] truncate text-xs">{t.note ?? "—"}</TableCell>
                    <TableCell className="text-xs">{t.actor?.name ?? (bn ? "সিস্টেম" : "System")}</TableCell>
                    <TableCell className={`text-right font-semibold tabular-nums ${t.amount < 0 ? "text-rose-400" : "text-emerald-400"}`}>
                      {t.amount > 0 ? "+" : ""}
                      {n(t.amount)}
                    </TableCell>
                  </TableRow>
                ))}
                {transactions.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                      {bn ? "কোনো ক্রেডিট লগ নেই" : "No credit transactions"}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <Pagination
              page={cPage}
              pageSize={PAGE_SIZE}
              total={txTotal}
              basePath={`/admin/workspaces/${workspace.id}`}
              params={{ tab: "credits", ...(pPage > 1 ? { pPage: String(pPage) } : {}) }}
              pageParam="cPage"
              lang={lang}
            />
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
