import Link from "next/link";
import { ReceiptText } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDateTime, formatMoney, formatNumber, formatOrderCode } from "@/lib/utils";
import { adminOrderFilterSchema } from "@/lib/validations/admin";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { AutoRefresh } from "@/components/shared/auto-refresh";
import { ChannelBadge, OrderStatusBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Global orders" };
const PAGE_SIZE = 30;

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireSuperAdmin();
  const filters = adminOrderFilterSchema.parse(await searchParams);

  const where: Prisma.OrderWhereInput = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.channel ? { channelType: filters.channel } : {}),
    ...(filters.workspace ? { workspaceId: filters.workspace } : {}),
  };

  const [orders, total, sum, workspaces] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (filters.page - 1) * PAGE_SIZE,
      include: { items: true, workspace: { select: { id: true, name: true } } },
    }),
    prisma.order.count({ where }),
    prisma.order.aggregate({ where, _sum: { total: true } }),
    prisma.workspace.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" }, take: 200 }),
  ]);

  return (
    <div className="animate-fade-up">
      <AutoRefresh intervalMs={15000} />
      <PageHeader eyebrow="Super Admin" title="Global orders" description={`${formatNumber(total)} orders · ${formatMoney(sum._sum.total ?? 0)} total value for the current filters.`} />
      <UrlFilters
        filters={[
          { key: "workspace", label: "Workspaces", options: workspaces.map((w) => ({ value: w.id, label: w.name })) },
          { key: "channel", label: "Channels", options: [{ value: "MESSENGER", label: "Messenger" }, { value: "INSTAGRAM", label: "Instagram" }] },
          { key: "status", label: "Statuses", options: [{ value: "PENDING", label: "Pending" }, { value: "CONFIRMED", label: "Confirmed" }, { value: "CANCELLED", label: "Cancelled" }] },
        ]}
      />
      {orders.length === 0 ? (
        <EmptyState icon={<ReceiptText />} title="No orders match these filters" />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <TableHead>Workspace</TableHead>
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
                    <p className="font-medium">{formatOrderCode(o.orderNumber, o.workspace.name)}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(o.createdAt)}</p>
                  </TableCell>
                  <TableCell>
                    <Link href={`/admin/workspaces/${o.workspace.id}`}>
                      <Badge variant="outline" className="hover:bg-white/[0.03]">{o.workspace.name}</Badge>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <p>{o.customerName}</p>
                    <p className="text-xs text-muted-foreground">
                      {o.phone} · {o.deliveryArea === "INSIDE_DHAKA" ? "Dhaka" : "Outside Dhaka"}
                    </p>
                  </TableCell>
                  <TableCell className="max-w-[240px] truncate text-xs">{o.items.map((i) => `${i.productTitle} ×${i.quantity}`).join(", ")}</TableCell>
                  <TableCell>
                    <ChannelBadge type={o.channelType} />
                  </TableCell>
                  <TableCell>
                    <OrderStatusBadge status={o.status} />
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{formatMoney(o.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination page={filters.page} pageSize={PAGE_SIZE} total={total} basePath="/admin/orders" params={{ workspace: filters.workspace, channel: filters.channel, status: filters.status }} />
        </Card>
      )}
    </div>
  );
}
