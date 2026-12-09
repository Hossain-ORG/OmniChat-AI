import Link from "next/link";
import { CheckCircle2, CircleDollarSign, Clock, MapPin, Phone, ReceiptText } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getI18n } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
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
  const [{ workspace }, { lang }] = await Promise.all([requireWorkspace(), getI18n()]);
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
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
      <PageHeader
        eyebrow={bn ? "বিক্রয়" : "Sales"}
        title={bn ? "অর্ডার" : "Orders"}
        description={
          bn
            ? "সব চ্যানেল থেকে AI-এর নেওয়া অর্ডার। অর্ডার ক্যানসেল করলে স্টক অটোমেটিক ফিরে আসে।"
            : "Orders booked by the AI across all channels. Cancelling an order restores stock automatically."
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={bn ? "মোট অর্ডার" : "Total orders"} value={n(totalOrders)} hint={bn ? "সব চ্যানেল" : "All channels"} icon={<ReceiptText />} tone="brand" />
        <StatCard label={bn ? "পেন্ডিং কনফার্মেশন" : "Pending confirmation"} value={n(pendingOrders)} hint={bn ? "টিম কলের অপেক্ষায়" : "Awaiting team call"} icon={<Clock />} tone="amber" />
        <StatCard label={bn ? "কনফার্মড অর্ডার" : "Confirmed orders"} value={n(confirmedOrders)} hint={bn ? "ডেলিভারির জন্য প্রস্তুত" : "Ready for delivery"} icon={<CheckCircle2 />} tone="emerald" />
        <StatCard
          label={bn ? "মোট বিক্রয়" : "Gross revenue"}
          value={localDigits(formatMoney(revenueAgg._sum.total ?? 0, workspace.currency), lang)}
          hint={bn ? "ক্যানসেল বাদে" : "Excludes cancelled"}
          icon={<CircleDollarSign />}
          tone="violet"
        />
      </div>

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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{bn ? "অর্ডার" : "Order"}</TableHead>
                <TableHead>{bn ? "কাস্টমার" : "Customer"}</TableHead>
                <TableHead>{bn ? "ডেলিভারি ঠিকানা" : "Delivery address"}</TableHead>
                <TableHead>{bn ? "পণ্যসমূহ" : "Items"}</TableHead>
                <TableHead>{bn ? "মোট" : "Total"}</TableHead>
                <TableHead>{bn ? "মাধ্যম" : "Source"}</TableHead>
                <TableHead>{bn ? "অবস্থা" : "Status"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="align-top">
              {orders.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <p className="font-semibold">#{localDigits(o.orderNumber, lang)}</p>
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
                      {o.deliveryArea === "INSIDE_DHAKA" ? (bn ? "ঢাকার ভেতরে" : "Inside Dhaka") : bn ? "ঢাকার বাইরে" : "Outside Dhaka"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs">
                    <ul className="space-y-0.5">
                      {o.items.map((i) => (
                        <li key={i.id}>
                          {i.productTitle}
                          {i.variant ? <span className="text-muted-foreground"> ({i.variant})</span> : null} × {localDigits(i.quantity, lang)}
                        </li>
                      ))}
                    </ul>
                    {o.note && (
                      <p className="mt-1 italic text-muted-foreground">
                        {bn ? "নোট:" : "Note:"} {o.note}
                      </p>
                    )}
                  </TableCell>
                  <TableCell>
                    <p className="font-semibold tabular-nums">{localDigits(formatMoney(o.total, workspace.currency), lang)}</p>
                    <p className="text-xs text-muted-foreground">
                      {bn ? `ডেলিভারি ${localDigits(formatMoney(o.deliveryCharge, workspace.currency), lang)} সহ` : `incl. ${formatMoney(o.deliveryCharge, workspace.currency)} delivery`}
                    </p>
                  </TableCell>
                  <TableCell>
                    <ChannelBadge type={o.channelType} />
                    {o.conversationId && (
                      <Link href={`/dashboard/inbox?c=${o.conversationId}`} className="mt-1.5 block text-xs text-primary hover:underline">
                        {bn ? "চ্যাট দেখুন →" : "View chat →"}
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
