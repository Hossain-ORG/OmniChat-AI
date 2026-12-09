import { AlertTriangle, CheckCircle2, Package, PackageX, Plus } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatMoney, formatNumber } from "@/lib/utils";
import { merchantProductFilterSchema } from "@/lib/validations/admin";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatCard } from "@/components/shared/stat-card";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { ProductDialog } from "@/components/merchant/product-dialog";
import { CsvImportDialog } from "@/components/merchant/csv-import-dialog";
import { ProductActiveSwitch, ProductRowActions } from "@/components/merchant/product-row-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Products" };
const PAGE_SIZE = 25;

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { workspace } = await requireWorkspace();
  const filters = merchantProductFilterSchema.parse(await searchParams);

  const where: Prisma.ProductWhereInput = {
    workspaceId: workspace.id,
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
            { variants: { contains: filters.q, mode: "insensitive" } },
            { description: { contains: filters.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [products, total, totalAll, activeCount, lowStockCount, outOfStockCount] = await Promise.all([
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
  ]);

  const addButton = (
    <div className="flex flex-wrap items-center gap-2">
      <CsvImportDialog />
      <ProductDialog
        trigger={
          <Button>
            <Plus /> Add product
          </Button>
        }
      />
    </div>
  );

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader eyebrow="Catalog" title="Products" description="Active products are the AI's knowledge base for answering questions and booking orders." actions={addButton} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total products" value={formatNumber(totalAll)} hint="In your catalog" icon={<Package />} tone="brand" />
        <StatCard label="Visible to AI" value={formatNumber(activeCount)} hint="Active in chat" icon={<CheckCircle2 />} tone="emerald" />
        <StatCard label="Low stock (1-5)" value={formatNumber(lowStockCount)} hint="Restock soon" icon={<AlertTriangle />} tone="amber" />
        <StatCard label="Out of stock" value={formatNumber(outOfStockCount)} hint="Active with 0 stock" icon={<PackageX />} tone={outOfStockCount ? "rose" : "sky"} />
      </div>

      <UrlFilters
        searchKey="q"
        searchPlaceholder="Search product name or variants…"
        filters={[
          {
            key: "visibility",
            label: "Visibility",
            options: [
              { value: "ACTIVE", label: "Visible to AI" },
              { value: "HIDDEN", label: "Hidden" },
            ],
          },
          {
            key: "stock",
            label: "Stock",
            options: [
              { value: "IN_STOCK", label: "In stock" },
              { value: "LOW", label: "Low stock (1-5)" },
              { value: "OUT", label: "Out of stock" },
            ],
          },
        ]}
      />

      {products.length === 0 ? (
        <EmptyState
          icon={<Package />}
          title={totalAll === 0 ? "No products yet" : "No matching products"}
          description={totalAll === 0 ? "Add your first product so the AI can quote prices and take orders." : "Try clearing or changing your search/filter."}
          action={totalAll === 0 ? addButton : undefined}
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>Price</TableHead>
                <TableHead>Stock</TableHead>
                <TableHead>Ordered</TableHead>
                <TableHead>Visible to AI</TableHead>
                <TableHead className="w-12" />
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
                      <div className="min-w-0">
                        <p className="truncate font-medium text-white">{p.title}</p>
                        {p.variants && <p className="max-w-xs truncate text-xs text-muted-foreground">{p.variants}</p>}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="font-medium tabular-nums">{formatMoney(p.price, workspace.currency)}</TableCell>
                  <TableCell>
                    {p.stock > 0 ? (
                      <span className={p.stock <= 5 ? "font-medium text-amber-300" : "tabular-nums"}>{p.stock}{p.stock <= 5 ? " · low" : ""}</span>
                    ) : (
                      <Badge variant="destructive">Out of stock</Badge>
                    )}
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">{p._count.orderItems}×</TableCell>
                  <TableCell>
                    <ProductActiveSwitch id={p.id} isActive={p.isActive} />
                  </TableCell>
                  <TableCell>
                    <ProductRowActions product={p} />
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
            params={{ q: filters.q || undefined, visibility: filters.visibility, stock: filters.stock }}
          />
        </Card>
      )}
    </div>
  );
}
