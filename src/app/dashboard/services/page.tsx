import { canEditModule } from "@/lib/permissions";
import Link from "next/link";
import { Briefcase, Eye, Plus, Sparkles } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireModule } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { parseProductImages } from "@/lib/product-variants";
import { formatMoney, formatNumber } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { ServiceActiveSwitch, ServiceRowActions } from "@/components/merchant/service-row-actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TABLE_PAGE_SIZE as PAGE_SIZE, parsePage } from "@/lib/pagination";

export const generateMetadata = pageTitle("Services", "সার্ভিস");

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { workspace, access } = await requireModule("services");
  const canEdit = canEditModule(access, "services");
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const q = sp.q?.trim() || "";
  const categoryFilter = sp.category?.trim() || "";
  const { lang } = await getI18n();
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);

  const where: Prisma.ServiceWhereInput = {
    workspaceId: workspace.id,
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { category: { contains: q, mode: "insensitive" } },
            { packages: { contains: q, mode: "insensitive" } },
            { description: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(categoryFilter ? { category: categoryFilter } : {}),
  };

  const [services, total, totalAll, activeCount, categoryRows] = await Promise.all([
    prisma.service.findMany({
      where,
      orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
      include: { _count: { select: { bookings: true } } },
    }),
    prisma.service.count({ where }),
    prisma.service.count({ where: { workspaceId: workspace.id } }),
    prisma.service.count({ where: { workspaceId: workspace.id, isActive: true } }),
    prisma.service.findMany({
      where: { workspaceId: workspace.id, category: { not: null } },
      select: { category: true },
      distinct: ["category"],
      orderBy: { category: "asc" },
    }),
  ]);

  const existingCategories = categoryRows.map((r) => r.category?.trim()).filter((c): c is string => Boolean(c));

  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow={bn ? "সার্ভিস ক্যাটালগ" : "Service Catalog"}
        title={bn ? "সার্ভিস তালিকা" : "Services"}
        description={
          bn
            ? "চালু থাকা সার্ভিসগুলো দেখে AI কাস্টমারদের ফি, প্যাকেজ ও সময়কাল জানায় এবং বুকিং নেয়।"
            : "Active services are offered by the AI with their fees, packages, duration, and booking support."
        }
        actions={
          canEdit ? (
            <Button asChild className="gap-1.5">
              <Link href="/dashboard/services/new">
                <Plus className="h-4 w-4" />
                {bn ? "সার্ভিস যোগ করুন" : "Add service"}
              </Link>
            </Button>
          ) : undefined
        }
      />

      <StatGrid cols={2}>
        <StatCard
          label={bn ? "মোট সার্ভিস" : "Total services"}
          value={n(totalAll)}
          hint={bn ? "আপনার ক্যাটালগে" : "In your catalog"}
          icon={<Briefcase />}
          tone="brand"
        />
        <StatCard
          label={bn ? "AI-তে চালু" : "Active for AI"}
          value={n(activeCount)}
          hint={bn ? "কাস্টমারের প্রশ্নে উত্তর দেয়" : "Offered by AI in chat"}
          icon={<Eye />}
          tone="emerald"
        />
      </StatGrid>

      <UrlFilters
        lang={lang}
        searchKey="q"
        searchPlaceholder={bn ? "সার্ভিসের নাম, ক্যাটাগরি বা প্যাকেজ খুঁজুন…" : "Search service name, category, or packages…"}
        filters={
          existingCategories.length > 0
            ? [
                {
                  key: "category",
                  label: bn ? "ক্যাটাগরি" : "Category",
                  options: existingCategories.map((c) => ({ value: c, label: c })),
                },
              ]
            : []
        }
      />

      {services.length === 0 ? (
        <EmptyState
          icon={<Sparkles />}
          title={q || categoryFilter ? (bn ? "কোনো সার্ভিস পাওয়া যায়নি" : "No matching services") : bn ? "এখনো কোনো সার্ভিস যোগ করা হয়নি" : "No services yet"}
          description={
            bn
              ? "আপনার প্রথম সার্ভিসটি যোগ করুন — এরপর AI নিজেই কাস্টমারদের সার্ভিস বুঝিয়ে বুকিং নেবে।"
              : "Add your first service so the AI can answer customer questions and take bookings."
          }
          action={
            !canEdit ? undefined : <Button asChild>
              <Link href="/dashboard/services/new">
                <Plus className="h-4 w-4" />
                {bn ? "সার্ভিস যোগ করুন" : "Add service"}
              </Link>
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{bn ? "সার্ভিস" : "Service"}</TableHead>
                  <TableHead>{bn ? "ক্যাটাগরি" : "Category"}</TableHead>
                  <TableHead className="text-right">{bn ? "ফি / দাম" : "Fee"}</TableHead>
                  <TableHead>{bn ? "সময়কাল" : "Duration"}</TableHead>
                  <TableHead>{bn ? "AI-তে দৃশ্যমান" : "Visible to AI"}</TableHead>
                  <TableHead className="text-right">{bn ? "অ্যাকশন" : "Action"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {services.map((s) => {
                  const thumb = parseProductImages(s)[0]?.url ?? s.imageUrl;
                  return (
                    <TableRow key={s.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          {thumb ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={thumb} alt="" className="h-10 w-10 shrink-0 rounded-lg border border-white/10 object-cover" />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-400">
                              <Briefcase className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-medium text-white">{s.title}</p>
                            {s.packages && (
                              <p className="max-w-[260px] truncate text-xs text-muted-foreground">{s.packages}</p>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-slate-300">{s.category || "—"}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-white">{money(s.price)}</TableCell>
                      <TableCell className="text-sm text-slate-300">{s.duration || "—"}</TableCell>
                      <TableCell>
                        <ServiceActiveSwitch id={s.id} isActive={s.isActive} title={s.title} lang={lang} readOnly={!canEdit} />
                      </TableCell>
                      <TableCell className="text-right">
                        <ServiceRowActions
                          readOnly={!canEdit}
                          service={s}
                          currency={workspace.currency}
                          bookingCount={s._count.bookings}
                          lang={lang}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <Pagination
            lang={lang}
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            basePath="/dashboard/services"
            params={{ q: q || undefined, category: categoryFilter || undefined }}
          />
        </Card>
      )}
    </div>
  );
}
