import { canEditModule } from "@/lib/permissions";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Package, PackageX, Plus } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireModule } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { formatMoney, formatNumber } from "@/lib/utils";
import { merchantProductFilterSchema } from "@/lib/validations/admin";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { CsvImportDialog } from "@/components/merchant/csv-import-dialog";
import { ProductActiveSwitch, ProductRowActions } from "@/components/merchant/product-row-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TABLE_PAGE_SIZE as PAGE_SIZE } from "@/lib/pagination";

export const generateMetadata = pageTitle("Products", "পণ্য");

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ workspace, access }, { lang }] = await Promise.all([requireModule("products"), getI18n()]);
  const canEdit = canEditModule(access, "products");
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const filters = merchantProductFilterSchema.parse(await searchParams);

  const where: Prisma.ProductWhereInput = {
    workspaceId: workspace.id,
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.visibility === "ACTIVE" ? { isActive: true } : filters.visibility === "HIDDEN" ? { isActive: false } : {}),
    ...(filters.stock === "OUT"
      ? { stock: 0 }
      : filters.stock === "LOW"
        ? { stock: { gt: 0, lte: 5 } }
        : filters.stock === "IN_STOCK"
          ? { stock: { gt: 0 } }
          : {}),
    ...(filters.q
      ? {
          OR: [
            { title: { contains: filters.q, mode: "insensitive" } },
            { category: { contains: filters.q, mode: "insensitive" } },
            { variants: { contains: filters.q, mode: "insensitive" } },
            { description: { contains: filters.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [products, total, totalAll, activeCount, lowStockCount, outOfStockCount, categoryRows] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
      take: PAGE_SIZE,
      skip: (filters.page - 1) * PAGE_SIZE,
      include: { _count: { select: { orderItems: true } } },
    }),
    prisma.product.count({ where }),
    prisma.product.count({ where: { workspaceId: workspace.id } }),
    prisma.product.count({ where: { workspaceId: workspace.id, isActive: true } }),
    prisma.product.count({ where: { workspaceId: workspace.id, isActive: true, stock: { gt: 0, lte: 5 } } }),
    prisma.product.count({ where: { workspaceId: workspace.id, isActive: true, stock: 0 } }),
    prisma.product.findMany({
      where: { workspaceId: workspace.id, category: { not: null } },
      select: { category: true },
      distinct: ["category"],
      orderBy: { category: "asc" },
    }),
  ]);
  const existingCategories = categoryRows
    .map((r) => r.category?.trim())
    .filter((c): c is string => Boolean(c));

  const addButton = !canEdit ? undefined : (
    <div className="flex flex-wrap items-center gap-2">
      <CsvImportDialog lang={lang} />
      <Button asChild>
        <Link href="/dashboard/products/new">
          <Plus /> {bn ? "পণ্য যোগ করুন" : "Add product"}
        </Link>
      </Button>
    </div>
  );

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow={bn ? "ক্যাটালগ" : "Catalog"}
        title={bn ? "পণ্য তালিকা" : "Products"}
        description={
          bn
            ? "চালু থাকা পণ্যগুলো দেখে AI কাস্টমারদের প্রশ্নের উত্তর দেয় ও অর্ডার নেয়।"
            : "Active products are the AI's knowledge base for answering questions and booking orders."
        }
        actions={addButton}
      />

      <StatGrid cols={4}>
        <StatCard label={bn ? "মোট পণ্য" : "Total products"} value={n(totalAll)} hint={bn ? "আপনার ক্যাটালগে" : "In your catalog"} icon={<Package />} tone="brand" />
        <StatCard label={bn ? "AI-তে দৃশ্যমান" : "Visible to AI"} value={n(activeCount)} hint={bn ? "চ্যাটে চালু" : "Active in chat"} icon={<CheckCircle2 />} tone="emerald" />
        <StatCard label={bn ? "কম স্টক (১-৫)" : "Low stock (1-5)"} value={n(lowStockCount)} hint={bn ? "দ্রুত রিস্টক করুন" : "Restock soon"} icon={<AlertTriangle />} tone="amber" />
        <StatCard label={bn ? "স্টক শেষ" : "Out of stock"} value={n(outOfStockCount)} hint={bn ? "স্টক ০ আছে" : "Active with 0 stock"} icon={<PackageX />} tone={outOfStockCount ? "rose" : "sky"} />
      </StatGrid>

      <UrlFilters
        lang={lang}
        searchKey="q"
        searchPlaceholder={bn ? "পণ্যের নাম বা ভ্যারিয়েন্ট খুঁজুন…" : "Search product name or variants…"}
        filters={[
          ...(existingCategories.length > 0
            ? [
                {
                  key: "category",
                  label: bn ? "ক্যাটাগরি" : "Category",
                  allLabel: bn ? "সব ক্যাটাগরি" : "All categories",
                  options: existingCategories.map((cat) => ({ value: cat, label: cat })),
                },
              ]
            : []),
          {
            key: "visibility",
            label: bn ? "দৃশ্যমানতা" : "Visibility",
            allLabel: bn ? "সব পণ্য" : "All visibility",
            options: [
              { value: "ACTIVE", label: bn ? "AI-তে দৃশ্যমান" : "Visible to AI" },
              { value: "HIDDEN", label: bn ? "লুকানো" : "Hidden" },
            ],
          },
          {
            key: "stock",
            label: bn ? "স্টক" : "Stock",
            allLabel: bn ? "সব স্টক" : "All stock",
            options: [
              { value: "IN_STOCK", label: bn ? "স্টকে আছে" : "In stock" },
              { value: "LOW", label: bn ? "কম স্টক (১-৫)" : "Low stock (1-5)" },
              { value: "OUT", label: bn ? "স্টক শেষ" : "Out of stock" },
            ],
          },
        ]}
      />

      {products.length === 0 ? (
        <EmptyState
          icon={<Package />}
          title={totalAll === 0 ? (bn ? "এখনো কোনো পণ্য নেই" : "No products yet") : bn ? "কোনো পণ্য পাওয়া যায়নি" : "No matching products"}
          description={
            totalAll === 0
              ? bn
                ? "প্রথম পণ্যটি যোগ করুন যাতে AI দাম বলতে ও অর্ডার নিতে পারে।"
                : "Add your first product so the AI can quote prices and take orders."
              : bn
                ? "অনুসন্ধান বা ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন।"
                : "Try clearing or changing your search/filter."
          }
          action={totalAll === 0 ? addButton : undefined}
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{bn ? "পণ্য" : "Product"}</TableHead>
                <TableHead>{bn ? "ক্যাটাগরি" : "Category"}</TableHead>
                <TableHead>{bn ? "দাম" : "Price"}</TableHead>
                <TableHead>{bn ? "স্টক" : "Stock"}</TableHead>
                <TableHead>{bn ? "অর্ডার" : "Ordered"}</TableHead>
                <TableHead>{bn ? "AI-তে দৃশ্যমান" : "Visible to AI"}</TableHead>
                <TableHead className="text-right">{bn ? "অ্যাকশন" : "Actions"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((p) => (
                <TableRow key={p.id} className={p.isActive ? undefined : "opacity-60"}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.imageUrl} alt="" className="h-11 w-11 rounded-lg border object-cover" loading="lazy" />
                      ) : (
                        <div className="flex h-11 w-11 items-center justify-center rounded-lg border bg-white/[0.03] text-muted-foreground">
                          <Package className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0 max-w-[240px] sm:max-w-xs">
                        <p className="truncate font-medium text-white" title={p.title}>
                          {p.title}
                        </p>
                        {p.variants && (
                          <p className="truncate text-xs text-muted-foreground" title={p.variants}>
                            {p.variants}
                          </p>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-slate-300">{p.category || "—"}</TableCell>
                  <TableCell className="font-medium tabular-nums">{localDigits(formatMoney(p.price, workspace.currency), lang)}</TableCell>
                  <TableCell>
                    {p.stock > 0 ? (
                      <span className={p.stock <= 5 ? "font-medium text-amber-300" : "tabular-nums"}>
                        {localDigits(p.stock, lang)}
                        {p.stock <= 5 ? (bn ? " · কম" : " · low") : ""}
                      </span>
                    ) : (
                      <Badge variant="destructive">{bn ? "স্টক শেষ" : "Out of stock"}</Badge>
                    )}
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">{localDigits(p._count.orderItems, lang)}</TableCell>
                  <TableCell>
                    <ProductActiveSwitch id={p.id} isActive={p.isActive} title={p.title} lang={lang} readOnly={!canEdit} />
                  </TableCell>
                  <TableCell>
                    <ProductRowActions
                      readOnly={!canEdit}
                      product={p}
                      existingCategories={existingCategories}
                      currency={workspace.currency}
                      orderCount={p._count.orderItems}
                      lang={lang}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination
            page={filters.page}
            pageSize={PAGE_SIZE}
            total={total}
            basePath="/dashboard/products"
            params={{ q: filters.q || undefined, category: filters.category, visibility: filters.visibility, stock: filters.stock }}
            lang={lang}
          />
        </Card>
      )}
    </div>
  );
}
