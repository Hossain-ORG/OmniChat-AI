import Link from "next/link";
import { CheckCircle2, CircleDollarSign, Clock, MapPin, Phone, ReceiptText } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/utils";
import { merchantOrderFilterSchema } from "@/lib/validations/admin";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ChannelBadge } from "@/components/shared/status-badges";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { OrderStatusSelect } from "@/components/merchant/order-status-select";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Orders" };
const PAGE_SIZE = 25;

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { workspace } = await requireWorkspace();
  const filters = merchantOrderFilterSchema.parse(await searchParams);

  const qNum = Number(filters.q);
  const where: Prisma.OrderWhereInput = {
    workspaceId: workspace.id,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.channel ? { channelType: filters.channel } : {}),
    ...(filters.area ? { deliveryArea: filters.area } : {}),
    ...(filters.q
      ? {
          OR: [
            { customerName: { contains: filters.q, mode: "insensitive" } },
            { phone: { contains: filters.q, mode: "insensitive" } },
            { address: { contains: filters.q, mode: "insensitive" } },
            ...(Number.isInteger(qNum) && qNum > 0 ? [{ orderNumber: qNum }] : []),
          ],
        }
      : {}),
  };

  const [orders, total, totalOrders, pendingOrders, confirmedOrders, revenueAgg] = await Promise.all([
    prisma.order.findMany({ where, orderBy: { createdAt: "desc" }, take: PAGE_SIZE, skip: (filters.page - 1) * PAGE_SIZE, include: { items: true } }),
    prisma.order.count({ where }),
    prisma.order.count({ where: { workspaceId: workspace.id } }),
    prisma.order.count({ where: { workspaceId: workspace.id, status: "PENDING" } }),
    prisma.order.count({ where: { workspaceId: workspace.id, status: "CONFIRMED" } }),
    prisma.order.aggregate({ where: { workspaceId: workspace.id, status: { not: "CANCELLED" } }, _sum: { total: true } }),
  ]);

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader eyebrow="Sales" title="Orders" description="Orders booked by the AI across all channels. Cancelling an order restores stock automatically." />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total orders" value={formatNumber(totalOrders)} hint="All channels" icon={<ReceiptText />} tone="brand" />
        <StatCard label="Pending confirmation" value={formatNumber(pendingOrders)} hint="Awaiting team call" icon={<Clock />} tone="amber" />
        <StatCard label="Confirmed orders" value={formatNumber(confirmedOrders)} hint="Ready for delivery" icon={<CheckCircle2 />} tone="emerald" />
        <StatCard label="Gross revenue" value={formatMoney(revenueAgg._sum.total ?? 0, workspace.currency)} hint="Excludes cancelled" icon={<CircleDollarSign />} tone="violet" />
      </div>

      <UrlFilters
        searchKey="q"
        searchPlaceholder="Search customer, phone, or #order…"
        filters={[
          { key: "status", label: "Statuses", options: [{ value: "PENDING", label: "Pending" }, { value: "CONFIRMED", label: "Confirmed" }, { value: "CANCELLED", label: "Cancelled" }] },
          { key: "channel", label: "Channels", options: [{ value: "MESSENGER", label: "Messenger" }, { value: "INSTAGRAM", label: "Instagram" }, { value: "WEB", label: "Website" }] },
          { key: "area", label: "Delivery areas", options: [{ value: "INSIDE_DHAKA", label: "Inside Dhaka" }, { value: "OUTSIDE_DHAKA", label: "Outside Dhaka" }] },
        ]}
      />

      {orders.length === 0 ? (
        <EmptyState icon={<ReceiptText />} title="No orders found" description="When a customer gives their name, phone, address and product, the AI books the order here." />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Delivery address</TableHead>
                <TableHead>Items</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="align-top">
              {orders.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <p className="font-semibold">#{o.orderNumber}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(o.createdAt)}</p>
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">{o.customerName}</p>
                    <a href={`tel:${o.phone}`} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                      <Phone className="h-3 w-3" /> {o.phone}
                    </a>
                  </TableCell>
                  <TableCell className="max-w-[240px]">
                    <p className="flex gap-1 text-xs text-slate-300">
                      <MapPin className="mt-0.5 h-3 w-3 shrink-0" /> {o.address}
                    </p>
                    <Badge variant="muted" className="mt-1.5">
                      {o.deliveryArea === "INSIDE_DHAKA" ? "Inside Dhaka" : "Outside Dhaka"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs">
                    <ul className="space-y-0.5">
                      {o.items.map((i) => (
                        <li key={i.id}>
                          {i.productTitle}
                          {i.variant ? <span className="text-muted-foreground"> ({i.variant})</span> : null} × {i.quantity}
                        </li>
                      ))}
                    </ul>
                    {o.note && <p className="mt-1 italic text-muted-foreground">Note: {o.note}</p>}
                  </TableCell>
                  <TableCell>
                    <p className="font-semibold tabular-nums">{formatMoney(o.total, workspace.currency)}</p>
                    <p className="text-xs text-muted-foreground">incl. {formatMoney(o.deliveryCharge, workspace.currency)} delivery</p>
                  </TableCell>
                  <TableCell>
                    <ChannelBadge type={o.channelType} />
                    {o.conversationId && (
                      <Link href={`/dashboard/inbox?c=${o.conversationId}`} className="mt-1.5 block text-xs text-primary hover:underline">
                        View chat →
                      </Link>
                    )}
                  </TableCell>
                  <TableCell>
                    <OrderStatusSelect orderId={o.id} status={o.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination
            page={filters.page}
            pageSize={PAGE_SIZE}
            total={total}
            basePath="/dashboard/orders"
            params={{ q: filters.q || undefined, status: filters.status, channel: filters.channel, area: filters.area }}
          />
        </Card>
      )}
    </div>
  );
}
