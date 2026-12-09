import Link from "next/link";
import { MapPin, Phone, ReceiptText } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDateTime, formatMoney } from "@/lib/utils";
import { adminOrderFilterSchema } from "@/lib/validations/admin";
import { PageHeader } from "@/components/shared/page-header";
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
  // Same strict schema as the admin monitor: unknown values fall back to "all".
  const filters = adminOrderFilterSchema.parse(await searchParams);

  const where: Prisma.OrderWhereInput = {
    workspaceId: workspace.id,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.channel ? { channelType: filters.channel } : {}),
  };
  const [orders, total] = await Promise.all([
    prisma.order.findMany({ where, orderBy: { createdAt: "desc" }, take: PAGE_SIZE, skip: (filters.page - 1) * PAGE_SIZE, include: { items: true } }),
    prisma.order.count({ where }),
  ]);

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Sales" title="Orders" description="Orders booked by the AI across all channels. Cancelling an order restores stock automatically." />
      <UrlFilters
        filters={[
          { key: "status", label: "Statuses", options: [{ value: "PENDING", label: "Pending" }, { value: "CONFIRMED", label: "Confirmed" }, { value: "CANCELLED", label: "Cancelled" }] },
          { key: "channel", label: "Channels", options: [{ value: "MESSENGER", label: "Messenger" }, { value: "INSTAGRAM", label: "Instagram" }] },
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
          <Pagination page={filters.page} pageSize={PAGE_SIZE} total={total} basePath="/dashboard/orders" params={{ status: filters.status, channel: filters.channel }} />
        </Card>
      )}
    </div>
  );
}
