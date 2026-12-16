import { canEditModule } from "@/lib/permissions";
import { CalendarCheck2, CheckCircle2, Clock, Sparkles } from "lucide-react";
import type { BookingStatus, Prisma } from "@prisma/client";
import { requireModule } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { formatBookingCode, formatDateTime, formatMoney, formatNumber } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { BookingRowActions, BookingStatusBadge } from "@/components/merchant/booking-row-actions";
import { ManualBookingDialog } from "@/components/merchant/manual-booking-dialog";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TABLE_PAGE_SIZE as PAGE_SIZE, parsePage } from "@/lib/pagination";

export const generateMetadata = pageTitle("Bookings", "বুকিং");

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { workspace, access } = await requireModule("bookings");
  const canEdit = canEditModule(access, "bookings");
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const q = sp.q?.trim() || "";
  const statusFilter =
    sp.status === "PENDING" || sp.status === "CONFIRMED" || sp.status === "COMPLETED" || sp.status === "CANCELLED"
      ? (sp.status as BookingStatus)
      : undefined;

  const { lang } = await getI18n();
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);

  // Mark unseen AI bookings as seen when the merchant visits Bookings page
  await prisma.booking.updateMany({
    where: { workspaceId: workspace.id, source: "AI", seenByHuman: false },
    data: { seenByHuman: true },
  });

  const where: Prisma.BookingWhereInput = {
    workspaceId: workspace.id,
    isTest: false,
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(q
      ? {
          OR: [
            { customerName: { contains: q, mode: "insensitive" } },
            { phone: { contains: q, mode: "insensitive" } },
            { serviceTitle: { contains: q, mode: "insensitive" } },
            { location: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [bookings, total, pendingCount, confirmedCount, completedCount, services] = await Promise.all([
    prisma.booking.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
      include: { actor: { select: { name: true } } },
    }),
    prisma.booking.count({ where }),
    prisma.booking.count({ where: { workspaceId: workspace.id, isTest: false, status: "PENDING" } }),
    prisma.booking.count({ where: { workspaceId: workspace.id, isTest: false, status: "CONFIRMED" } }),
    prisma.booking.count({ where: { workspaceId: workspace.id, isTest: false, status: "COMPLETED" } }),
    prisma.service.findMany({
      where: { workspaceId: workspace.id },
      orderBy: [{ isActive: "desc" }, { title: "asc" }],
      select: { id: true, title: true, price: true, duration: true, packages: true },
    }),
  ]);

  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow={bn ? "অ্যাপয়েন্টমেন্ট ও বুকিং" : "Appointments & Bookings"}
        title={bn ? "সার্ভিস বুকিং" : "Service Bookings"}
        description={
          bn
            ? "চ্যাট থেকে AI যেসব সার্ভিস বুকিং নিয়েছে সেগুলো এখান থেকে কনফার্ম ও ম্যানেজ করুন।"
            : "Review and manage service bookings & appointments scheduled through AI chat."
        }
        actions={canEdit ? <ManualBookingDialog services={services} lang={lang} currency={workspace.currency} /> : undefined}
      />

      <StatGrid cols={3}>
        <StatCard label={bn ? "পেন্ডিং" : "Pending"} value={n(pendingCount)} icon={<Clock />} tone="amber" />
        <StatCard label={bn ? "কনফার্মড" : "Confirmed"} value={n(confirmedCount)} icon={<CalendarCheck2 />} tone="brand" />
        <StatCard label={bn ? "সম্পন্ন" : "Completed"} value={n(completedCount)} icon={<CheckCircle2 />} tone="emerald" />
      </StatGrid>

      <UrlFilters
        lang={lang}
        searchKey="q"
        searchPlaceholder={bn ? "কাস্টমার, ফোন বা সার্ভিসের নাম খুঁজুন…" : "Search customer, phone, or service…"}
        filters={[
          {
            key: "status",
            label: bn ? "স্ট্যাটাস" : "Status",
            options: [
              { value: "PENDING", label: bn ? "পেন্ডিং" : "Pending" },
              { value: "CONFIRMED", label: bn ? "কনফার্মড" : "Confirmed" },
              { value: "COMPLETED", label: bn ? "সম্পন্ন" : "Completed" },
              { value: "CANCELLED", label: bn ? "বাতিল" : "Cancelled" },
            ],
          },
        ]}
      />

      {bookings.length === 0 ? (
        <EmptyState
          icon={<Sparkles />}
          title={bn ? "এখনো কোনো বুকিং নেই" : "No bookings yet"}
          description={
            bn
              ? "কাস্টমার মেসেঞ্জার, ইনস্টাগ্রাম বা ওয়েব চ্যাটে সার্ভিস বুক করলে এখানে দেখতে পাবেন।"
              : "When customers book a service via Messenger, Instagram, or Web Chat, bookings appear here."
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{bn ? "সিরিয়াল নম্বর" : "Serial No."}</TableHead>
                  <TableHead>{bn ? "কাস্টমার" : "Customer"}</TableHead>
                  <TableHead>{bn ? "সার্ভিস" : "Service"}</TableHead>
                  <TableHead>{bn ? "তারিখ ও সময়" : "Schedule"}</TableHead>
                  <TableHead className="text-right">{bn ? "ফি" : "Fee"}</TableHead>
                  <TableHead>{bn ? "স্ট্যাটাস" : "Status"}</TableHead>
                  <TableHead className="text-right">{bn ? "অ্যাকশন" : "Action"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bookings.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      <span className="font-mono text-white">{formatBookingCode(b.bookingNumber, b.createdAt)}</span>
                      <p>{formatDateTime(b.createdAt)}</p>
                    </TableCell>
                    <TableCell>
                      <p className="font-medium text-white">{b.customerName}</p>
                      <p className="font-mono text-xs text-muted-foreground">{b.phone}</p>
                    </TableCell>
                    <TableCell>
                      <p className="font-medium text-slate-200">{b.serviceTitle}</p>
                      {b.packageName && <p className="text-xs text-muted-foreground">{b.packageName}</p>}
                    </TableCell>
                    <TableCell className="text-xs text-slate-300">
                      <p>{b.preferredDate || "—"}</p>
                      {b.preferredTime && <p className="text-muted-foreground">{b.preferredTime}</p>}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-white">
                      {money(b.price)}
                    </TableCell>
                    <TableCell>
                      <BookingStatusBadge status={b.status} lang={lang} />
                      {b.actor && (
                        <p className="mt-1 max-w-[140px] truncate text-[11px] text-muted-foreground" title={b.actor.name}>
                          {lang === "bn" ? `শেষ পরিবর্তন: ${b.actor.name}` : `Last change: ${b.actor.name}`}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <BookingRowActions booking={b} currency={workspace.currency} lang={lang} services={services} readOnly={!canEdit} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination
            lang={lang}
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            basePath="/dashboard/bookings"
            params={{ q: q || undefined, status: statusFilter }}
          />
        </Card>
      )}
    </div>
  );
}
