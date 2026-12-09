import { Package, PackageX, Plus } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatMoney, formatNumber } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatCard } from "@/components/shared/stat-card";
import { ProductDialog } from "@/components/merchant/product-dialog";
import { CsvImportDialog } from "@/components/merchant/csv-import-dialog";
import { ProductActiveSwitch, ProductRowActions } from "@/components/merchant/product-row-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Products" };

export default async function ProductsPage() {
  const { workspace } = await requireWorkspace();
  const products = await prisma.product.findMany({
    where: { workspaceId: workspace.id },
    orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    include: { _count: { select: { orderItems: true } } },
  });
  const active = products.filter((p) => p.isActive).length;
  const outOfStock = products.filter((p) => p.isActive && p.stock === 0).length;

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
    <div className="animate-fade-up">
      <PageHeader eyebrow="Catalog" title="Products" description="Active products are the AI's knowledge base for answering questions and booking orders." actions={addButton} />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Total products" value={formatNumber(products.length)} icon={<Package />} />
        <StatCard label="Visible to AI" value={formatNumber(active)} icon={<Package />} tone="emerald" />
        <StatCard label="Out of stock" value={formatNumber(outOfStock)} hint="Active but stock is 0" icon={<PackageX />} tone={outOfStock ? "rose" : "sky"} />
      </div>

      {products.length === 0 ? (
        <EmptyState icon={<Package />} title="No products yet" description="Add your first product so the AI can quote prices and take orders." action={addButton} />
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
        </Card>
      )}
    </div>
  );
}
