import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Ban, Bot, Coins, MessageCircle, Package, ReceiptText } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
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

  const [products, orders, conversations, transactions, aiReplies, revenue, usage] = await Promise.all([
    prisma.product.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.order.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" }, take: 25, include: { items: true } }),
    prisma.conversation.findMany({
      where: { workspaceId: workspace.id },
      orderBy: { lastMessageAt: "desc" },
      take: 25,
      include: { channel: { select: { type: true } }, messages: { where: { role: { not: "SYSTEM" } }, orderBy: { createdAt: "desc" }, take: 1 } },
    }),
    prisma.creditTransaction.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" }, take: 50, include: { actor: { select: { name: true } } } }),
    prisma.message.count({ where: { workspaceId: workspace.id, role: "AI" } }),
    prisma.order.aggregate({ where: { workspaceId: workspace.id, status: { not: "CANCELLED" } }, _sum: { total: true } }),
    prisma.creditTransaction.aggregate({ where: { workspaceId: workspace.id, type: "USAGE" }, _sum: { amount: true } }),
  ]);

  const credits = workspace.freeCredits + workspace.paidCredits;

  return (
    <div className="animate-fade-up">
      <Button asChild variant="ghost" size="sm" className="mb-3 -ml-2">
        <Link href="/admin/workspaces">
          <ArrowLeft /> All workspaces
        </Link>
      </Button>
      <PageHeader
        eyebrow={<span className="flex items-center gap-2">Workspace <WorkspaceStatusBadge status={workspace.status} /></span>}
        title={workspace.name}
        description={`/${workspace.slug} · created ${formatDateTime(workspace.createdAt)} · widget key ${workspace.publicKey}`}
        actions={<WorkspaceHeaderActions workspace={{ id: workspace.id, name: workspace.name, status: workspace.status, freeCredits: workspace.freeCredits, paidCredits: workspace.paidCredits }} />}
      />

      {workspace.status === "SUSPENDED" && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          <Ban className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Suspended {workspace.suspendedAt ? timeAgo(workspace.suspendedAt) : ""}
            {workspace.suspendedReason ? ` — ${workspace.suspendedReason}` : ""}
          </span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Credits remaining" value={<span className={credits === 0 ? "text-rose-400" : undefined}>{formatNumber(credits)}</span>} hint={`${formatNumber(workspace.freeCredits)} free · ${formatNumber(workspace.paidCredits)} paid`} icon={<Coins />} tone={credits === 0 ? "rose" : "amber"} />
        <StatCard label="AI replies" value={formatNumber(aiReplies)} hint={`${formatNumber(-(usage._sum.amount ?? 0))} credits consumed`} icon={<Bot />} tone="violet" />
        <StatCard label="Orders" value={formatNumber(workspace._count.orders)} hint={`${formatMoney(revenue._sum.total ?? 0, workspace.currency)} order value`} icon={<ReceiptText />} tone="emerald" />
        <StatCard label="Conversations" value={formatNumber(workspace._count.conversations)} hint={`${formatNumber(workspace._count.products)} products in catalog`} icon={<MessageCircle />} tone="sky" />
      </div>

      <Tabs defaultValue="overview" className="mt-6">
        <TabsList className="flex-wrap">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="orders">Orders</TabsTrigger>
          <TabsTrigger value="conversations">Conversations</TabsTrigger>
          <TabsTrigger value="products">Products</TabsTrigger>
          <TabsTrigger value="credits">Credit log</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Team</CardTitle>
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
                      {m.user.email} · last login {m.user.lastLoginAt ? timeAgo(m.user.lastLoginAt) : "never"}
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
              <CardTitle>Channels</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {workspace.channels.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <ChannelBadge type={c.type} />
                    <span className="text-sm">{c.name}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    {formatNumber(c._count.conversations)} chats
                    <Badge variant={c.isActive ? "success" : "muted"}>{c.isActive ? "Active" : "Off"}</Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Business profile</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Language</p>
                <p>{workspace.language}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Delivery charges</p>
                <p>
                  Inside Dhaka {formatMoney(workspace.deliveryChargeInsideDhaka)} · Outside {formatMoney(workspace.deliveryChargeOutsideDhaka)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Payment policy</p>
                <p className="text-slate-300">{workspace.paymentPolicy ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">AI auto-reply</p>
                <p>{workspace.aiEnabled ? "Enabled" : "Disabled by merchant"}</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="orders">
          <Card className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Items</TableHead>
                  <TableHead>Channel</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell>
                      <p className="font-medium">#{o.orderNumber}</p>
                      <p className="text-xs text-muted-foreground">{formatDateTime(o.createdAt)}</p>
                    </TableCell>
                    <TableCell>
                      <p>{o.customerName}</p>
                      <p className="text-xs text-muted-foreground">{o.phone}</p>
                    </TableCell>
                    <TableCell className="max-w-[240px] truncate text-xs">{o.items.map((i) => `${i.productTitle} ×${i.quantity}`).join(", ")}</TableCell>
                    <TableCell>
                      <ChannelBadge type={o.channelType} />
                    </TableCell>
                    <TableCell>
                      <OrderStatusBadge status={o.status} />
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{formatMoney(o.total, workspace.currency)}</TableCell>
                  </TableRow>
                ))}
                {orders.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                      No orders yet
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="conversations">
          <Card className="divide-y">
            {conversations.map((c) => (
              <div key={c.id} className="flex items-center gap-3 px-5 py-3">
                <ChannelBadge type={c.channel.type} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{c.customerName ?? `Visitor ${c.externalUserId.slice(-5)}`}</p>
                  <p className="truncate text-xs text-muted-foreground">{c.messages[0] ? truncate(c.messages[0].content, 120) : "—"}</p>
                </div>
                {c.humanTakeover && <Badge variant="warning">Human</Badge>}
                <span className="text-xs text-muted-foreground">{timeAgo(c.lastMessageAt)}</span>
              </div>
            ))}
            {conversations.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">No conversations yet</p>}
          </Card>
        </TabsContent>

        <TabsContent value="products">
          <Card className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">Stock</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="flex items-center gap-2">
                      <Package className="h-4 w-4 text-muted-foreground" /> {p.title}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(p.price, workspace.currency)}</TableCell>
                    <TableCell className="text-right tabular-nums">{p.stock}</TableCell>
                    <TableCell>
                      <Badge variant={p.isActive ? "success" : "muted"}>{p.isActive ? "Active" : "Hidden"}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
                {products.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                      No products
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
                  <TableHead>When</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Bucket</TableHead>
                  <TableHead>Note</TableHead>
                  <TableHead>By</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(t.createdAt)}</TableCell>
                    <TableCell>
                      <CreditTxBadge type={t.type} />
                    </TableCell>
                    <TableCell className="text-xs">{t.bucket}</TableCell>
                    <TableCell className="max-w-[280px] truncate text-xs">{t.note ?? "—"}</TableCell>
                    <TableCell className="text-xs">{t.actor?.name ?? "System"}</TableCell>
                    <TableCell className={`text-right font-semibold tabular-nums ${t.amount < 0 ? "text-rose-400" : "text-emerald-400"}`}>
                      {t.amount > 0 ? "+" : ""}
                      {formatNumber(t.amount)}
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
