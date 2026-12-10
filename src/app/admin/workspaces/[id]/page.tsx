import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Ban, Bot, Coins, MessageCircle, Package, ReceiptText } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { formatDateTime, formatMoney, formatNumber, initials, timeAgo, truncate } from "@/lib/utils";
import { idSchema } from "@/lib/validations/common";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { ChannelBadge, CreditTxBadge, OrderStatusBadge, WorkspaceStatusBadge } from "@/components/shared/status-badges";
import { WorkspaceHeaderActions } from "@/components/admin/workspace-actions";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Workspace details" };

export default async function AdminWorkspaceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSuperAdmin();
  const parsedId = idSchema.safeParse((await params).id);
  if (!parsedId.success) notFound();

  const workspace = await prisma.workspace.findUnique({
    where: { id: parsedId.data },
    include: {
      memberships: { include: { user: { select: { id: true, name: true, email: true, image: true, lastLoginAt: true, googleId: true } } } },
      channels: { include: { _count: { select: { conversations: true } } } },
      _count: { select: { products: true, orders: true, conversations: true } },
    },
  });
  if (!workspace) notFound();

  const [products, transactions, aiReplies, revenue, usage, lang] = await Promise.all([
    prisma.product.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" }, take: 10 }),
    prisma.creditTransaction.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" }, take: 10, include: { actor: { select: { name: true } } } }),
    prisma.message.count({ where: { workspaceId: workspace.id, role: "AI" } }),
    prisma.order.aggregate({ where: { workspaceId: workspace.id, status: "CONFIRMED" }, _sum: { total: true } }),
    prisma.creditTransaction.aggregate({ where: { workspaceId: workspace.id, type: "USAGE" }, _sum: { amount: true } }),
    getLang(),
  ]);
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number, currency?: string) => localDigits(formatMoney(v, currency), lang);

  const credits = workspace.freeCredits + workspace.paidCredits;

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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
          label={bn ? "অর্ডার" : "Orders"}
          value={n(workspace._count.orders)}
          hint={bn ? `${money(revenue._sum.total ?? 0, workspace.currency)} অর্ডার মূল্য` : `${money(revenue._sum.total ?? 0, workspace.currency)} order value`}
          icon={<ReceiptText />}
          tone="emerald"
        />
        <StatCard
          label={bn ? "কনভারসেশন" : "Conversations"}
          value={n(workspace._count.conversations)}
          hint={bn ? `ক্যাটালগে ${n(workspace._count.products)}টি প্রোডাক্ট` : `${n(workspace._count.products)} products in catalog`}
          icon={<MessageCircle />}
          tone="sky"
        />
      </div>

      <Tabs defaultValue="overview" className="mt-6">
        <TabsList className="flex-wrap">
          <TabsTrigger value="overview">{bn ? "ওভারভিউ" : "Overview"}</TabsTrigger>
          <TabsTrigger value="products">{bn ? "প্রোডাক্ট" : "Products"}</TabsTrigger>
          <TabsTrigger value="credits">{bn ? "ক্রেডিট লগ" : "Credit log"}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{bn ? "টিম" : "Team"}</CardTitle>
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
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    {n(c._count.conversations)} {bn ? "চ্যাট" : "chats"}
                    <Badge variant={c.isActive ? "success" : "muted"}>{c.isActive ? (bn ? "সক্রিয়" : "Active") : (bn ? "বন্ধ" : "Off")}</Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>{bn ? "বিজনেস প্রোফাইল" : "Business profile"}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{bn ? "ভাষা" : "Language"}</p>
                <p>{workspace.language}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{bn ? "ডেলিভারি চার্জ" : "Delivery charges"}</p>
                <p>
                  {bn ? "ঢাকার ভেতরে" : "Inside Dhaka"} {money(workspace.deliveryChargeInsideDhaka)} · {bn ? "বাইরে" : "Outside"}{" "}
                  {money(workspace.deliveryChargeOutsideDhaka)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{bn ? "পেমেন্ট পলিসি" : "Payment policy"}</p>
                <p className="text-slate-300">{workspace.paymentPolicy ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{bn ? "AI অটো-রিপ্লাই" : "AI auto-reply"}</p>
                <p>{workspace.aiEnabled ? (bn ? "চালু" : "Enabled") : (bn ? "মার্চেন্ট কর্তৃক বন্ধ" : "Disabled by merchant")}</p>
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
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
