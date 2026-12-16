import { effectiveDeliveryCharge } from "@/lib/delivery";
import { CheckCircle2, CircleDollarSign, Clock, Phone, ReceiptText } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireModule } from "@/lib/auth";
import { canEditModule } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { formatDateTime, formatMoney, formatNumber, formatOrderCode, parseSequenceFromCode } from "@/lib/utils";
import { merchantOrderFilterSchema } from "@/lib/validations/admin";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ChannelBadge, OrderSourceBadge, OrderStatusBadge, TestOrderBadge } from "@/components/shared/status-badges";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { OrderStatusSelect } from "@/components/merchant/order-status-select";
import { OrderViewButton } from "@/components/merchant/order-view-button";
import { ManualOrderDialog } from "@/components/merchant/manual-order-dialog";
import { OrderEditProvider } from "@/components/merchant/order-edit-context";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TABLE_PAGE_SIZE as PAGE_SIZE } from "@/lib/pagination";

export const generateMetadata = pageTitle("Orders", "অর্ডার");

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ workspace, access }, { lang }] = await Promise.all([requireModule("orders"), getI18n()]);
  const canEdit = canEditModule(access, "orders");
  await prisma.order.updateMany({
    where: { workspaceId: workspace.id, seenByHuman: false },
    data: { seenByHuman: true },
  });
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const filters = merchantOrderFilterSchema.parse(await searchParams);

  const qDigits = filters.q?.match(/\d+/)?.[0];
  const qNum = qDigits ? parseSequenceFromCode(qDigits) : Number.NaN;
  const channelWhere: Prisma.OrderWhereInput =
    filters.channel === "SANDBOX"
      ? { OR: [{ isTest: true }, { conversation: { externalUserId: { startsWith: "sandbox_" } } }] }
      : filters.channel === "WEB"
        ? { channelType: "WEB", isTest: false, NOT: { conversation: { externalUserId: { startsWith: "sandbox_" } } } }
        : filters.channel
          ? { channelType: filters.channel }
          : {};

  const where: Prisma.OrderWhereInput = {
    workspaceId: workspace.id,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.area ? { deliveryArea: filters.area } : {}),
    ...channelWhere,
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

  const [orders, total, totalOrders, pendingOrders, confirmedOrders, revenueAgg, products] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (filters.page - 1) * PAGE_SIZE,
      include: { items: true, conversation: { select: { externalUserId: true } }, actor: { select: { name: true } } },
    }),
    prisma.order.count({ where }),
    prisma.order.count({ where: { workspaceId: workspace.id } }),
    prisma.order.count({ where: { workspaceId: workspace.id, status: "PENDING" } }),
    prisma.order.count({ where: { workspaceId: workspace.id, status: "CONFIRMED" } }),
    prisma.order.aggregate({ where: { workspaceId: workspace.id, status: "CONFIRMED" }, _sum: { total: true } }),
    prisma.product.findMany({
      where: { workspaceId: workspace.id, isActive: true, stock: { gt: 0 } },
      orderBy: { title: "asc" },
      select: { id: true, title: true, price: true, stock: true, variants: true },
      take: 200,
    }),
  ]);

  // Editing an order needs its products even when they are now out of stock or inactive.
  const productSelect = { id: true, title: true, price: true, stock: true, variants: true } as const;
  const knownIds = new Set(products.map((p) => p.id));
  const missingIds = [
    ...new Set(orders.flatMap((o) => o.items.map((i) => i.productId)).filter((id): id is string => Boolean(id) && !knownIds.has(id!))),
  ];
  const extraProducts = missingIds.length
    ? await prisma.product.findMany({ where: { workspaceId: workspace.id, id: { in: missingIds } }, select: productSelect })
    : [];
  const defaultInsideDhaka = effectiveDeliveryCharge(workspace, "INSIDE_DHAKA");
  const defaultOutsideDhaka = effectiveDeliveryCharge(workspace, "OUTSIDE_DHAKA");

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow={bn ? "বিক্রয়" : "Sales"}
        title={bn ? "অর্ডার" : "Orders"}
        description={
          bn
            ? "AI-এর নেওয়া ও ম্যানুয়াল অর্ডার। অর্ডার ক্যানসেল করলে স্টক অটোমেটিক ফিরে আসে।"
            : "AI and manual orders across all channels. Cancelling an order restores stock automatically."
        }
        actions={
          canEdit ? (
            <ManualOrderDialog
              products={products}
              currency={workspace.currency}
              defaultInsideDhaka={defaultInsideDhaka}
              defaultOutsideDhaka={defaultOutsideDhaka}
              lang={lang}
            />
          ) : undefined
        }
      />

      <StatGrid cols={4}>
        <StatCard label={bn ? "মোট অর্ডার" : "Total orders"} value={n(totalOrders)} hint={bn ? "সব চ্যানেল" : "All channels"} icon={<ReceiptText />} tone="brand" />
        <StatCard label={bn ? "পেন্ডিং কনফার্মেশন" : "Pending confirmation"} value={n(pendingOrders)} hint={bn ? "টিম কলের অপেক্ষায়" : "Awaiting team call"} icon={<Clock />} tone="amber" />
        <StatCard label={bn ? "কনফার্মড অর্ডার" : "Confirmed orders"} value={n(confirmedOrders)} hint={bn ? "ডেলিভারির জন্য প্রস্তুত" : "Ready for delivery"} icon={<CheckCircle2 />} tone="emerald" />
        <StatCard
          label={bn ? "মোট বিক্রয়" : "Gross revenue"}
          value={localDigits(formatMoney(revenueAgg._sum.total ?? 0, workspace.currency), lang)}
          hint={bn ? "শুধু কনফার্মড অর্ডার" : "Confirmed orders only"}
          icon={<CircleDollarSign />}
          tone="violet"
        />
      </StatGrid>

      <UrlFilters
        lang={lang}
        searchKey="q"
        searchPlaceholder={bn ? "কাস্টমার, ফোন বা #অর্ডার খুঁজুন…" : "Search customer, phone, or #order…"}
        filters={[
          {
            key: "status",
            label: bn ? "অবস্থা" : "Statuses",
            allLabel: bn ? "সব অবস্থা" : "All statuses",
            options: [
              { value: "PENDING", label: bn ? "পেন্ডিং" : "Pending" },
              { value: "CONFIRMED", label: bn ? "কনফার্মড" : "Confirmed" },
              { value: "CANCELLED", label: bn ? "ক্যানসেল" : "Cancelled" },
            ],
          },
          {
            key: "channel",
            label: bn ? "চ্যানেল" : "Channels",
            allLabel: bn ? "সব চ্যানেল" : "All channels",
            options: [
              { value: "MESSENGER", label: "Messenger" },
              { value: "INSTAGRAM", label: "Instagram" },
              { value: "WEB", label: bn ? "ওয়েবসাইট" : "Website" },
              { value: "SANDBOX", label: bn ? "পরীক্ষা চ্যাট" : "Test chat" },
              { value: "OTHERS", label: bn ? "অন্যান্য" : "Others" },
            ],
          },
          {
            key: "area",
            label: bn ? "এলাকা" : "Delivery areas",
            allLabel: bn ? "সব এলাকা" : "All areas",
            options: [
              { value: "INSIDE_DHAKA", label: bn ? "ঢাকার ভেতরে" : "Inside Dhaka" },
              { value: "OUTSIDE_DHAKA", label: bn ? "ঢাকার বাইরে" : "Outside Dhaka" },
            ],
          },
        ]}
      />

      {orders.length === 0 ? (
        <EmptyState
          icon={<ReceiptText />}
          title={bn ? "কোনো অর্ডার পাওয়া যায়নি" : "No orders found"}
          description={
            bn
              ? "কাস্টমার নাম, ফোন, ঠিকানা ও পণ্য দিলে AI এখানে অর্ডার বুক করে রাখে।"
              : "When a customer gives their name, phone, address and product, the AI books the order here."
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <OrderEditProvider value={canEdit ? { products: [...products, ...extraProducts], defaultInsideDhaka, defaultOutsideDhaka } : null}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{bn ? "অর্ডার" : "Order"}</TableHead>
                <TableHead>{bn ? "কাস্টমার" : "Customer"}</TableHead>
                <TableHead>{bn ? "মোট" : "Total"}</TableHead>
                <TableHead>{bn ? "মাধ্যম" : "Source"}</TableHead>
                <TableHead>{bn ? "অবস্থা" : "Status"}</TableHead>
                <TableHead className="text-right">{bn ? "অ্যাকশন" : "Action"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((o) => {
                const isSandbox = Boolean(o.conversation?.externalUserId?.startsWith("sandbox_")) || (o.channelType === "WEB" && o.isTest);
                return (
                <TableRow key={o.id}>
                  <TableCell>
                    <p className="font-semibold">{formatOrderCode(o.orderNumber, o.createdAt)}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(o.createdAt)}</p>
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">{o.customerName}</p>
                    <a href={`tel:${o.phone}`} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                      <Phone className="h-3 w-3" /> {o.phone}
                    </a>
                  </TableCell>
                  <TableCell>
                    <p className="font-semibold tabular-nums">{localDigits(formatMoney(o.total, workspace.currency), lang)}</p>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isSandbox ? (
                        <TestOrderBadge lang={lang} sandbox />
                      ) : (
                        <>
                          <ChannelBadge type={o.channelType} />
                          {o.isTest && <TestOrderBadge lang={lang} />}
                        </>
                      )}
                      <OrderSourceBadge source={o.source} lang={lang} />
                    </div>
                  </TableCell>
                  <TableCell>
                    {canEdit ? <OrderStatusSelect orderId={o.id} status={o.status} lang={lang} /> : <OrderStatusBadge status={o.status} />}
                    {o.actor && (
                      <p className="mt-1 max-w-[140px] truncate text-[11px] text-muted-foreground" title={o.actor.name}>
                        {lang === "bn" ? `শেষ পরিবর্তন: ${o.actor.name}` : `Last change: ${o.actor.name}`}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <OrderViewButton
                      order={{
                        id: o.id,
                        orderNumber: o.orderNumber,
                        orderCode: formatOrderCode(o.orderNumber, o.createdAt),
                        createdAtText: formatDateTime(o.createdAt),
                        customerName: o.customerName,
                        phone: o.phone,
                        address: o.address,
                        deliveryArea: o.deliveryArea,
                        subtotal: o.subtotal,
                        deliveryCharge: o.deliveryCharge,
                        total: o.total,
                        status: o.status,
                        channelType: o.channelType,
                        source: o.source,
                        isTest: o.isTest,
                        isSandbox,
                        conversationId: o.conversationId,
                        note: o.note,
                        items: o.items.map((i) => ({
                          id: i.id,
                          productId: i.productId,
                          productTitle: i.productTitle,
                          variant: i.variant,
                          quantity: i.quantity,
                          unitPrice: i.unitPrice,
                          lineTotal: i.lineTotal,
                        })),
                      }}
                      currency={workspace.currency}
                      lang={lang}
                    />
                  </TableCell>
                </TableRow>
                );
              })}
            </TableBody>
          </Table>
          </OrderEditProvider>
          <Pagination
            page={filters.page}
            pageSize={PAGE_SIZE}
            total={total}
            basePath="/dashboard/orders"
            params={{ q: filters.q || undefined, status: filters.status, channel: filters.channel, area: filters.area }}
            lang={lang}
          />
        </Card>
      )}
    </div>
  );
}
