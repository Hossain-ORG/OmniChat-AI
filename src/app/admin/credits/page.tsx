import Link from "next/link";
import { Coins, History, MinusCircle, PlusCircle } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { adminCreditLogFilterSchema } from "@/lib/validations/admin";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatCard } from "@/components/shared/stat-card";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { CreditTxBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Credit audit log" };
const PAGE_SIZE = 40;

export default async function AdminCreditsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireSuperAdmin();
  const filters = adminCreditLogFilterSchema.parse(await searchParams);
  const scope: Prisma.CreditTransactionWhereInput = filters.workspace ? { workspaceId: filters.workspace } : {};
  const where: Prisma.CreditTransactionWhereInput = { ...scope, ...(filters.type ? { type: filters.type } : {}) };

  const [transactions, total, byType, workspaces] = await Promise.all([
    prisma.creditTransaction.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (filters.page - 1) * PAGE_SIZE,
      include: { workspace: { select: { id: true, name: true } }, actor: { select: { name: true, email: true } } },
    }),
    prisma.creditTransaction.count({ where }),
    prisma.creditTransaction.groupBy({ by: ["type"], where: scope, _sum: { amount: true } }),
    prisma.workspace.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" }, take: 200 }),
  ]);
  const sumOf = (t: string) => byType.find((b) => b.type === t)?._sum.amount ?? 0;
  const issued = sumOf("GRANT") + sumOf("TOPUP") + sumOf("ADMIN_GRANT");

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="System health" title="Credit audit log" description="Every credit movement across all workspaces — AI usage, top-ups and admin adjustments." />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Credits issued" value={formatNumber(issued)} hint="Free grants, top-ups & admin grants" icon={<PlusCircle />} tone="emerald" />
        <StatCard label="Consumed by AI" value={formatNumber(-sumOf("USAGE"))} hint="1 credit per delivered AI reply" icon={<Coins />} tone="amber" />
        <StatCard label="Admin deductions" value={formatNumber(-sumOf("ADMIN_DEDUCT"))} icon={<MinusCircle />} tone="rose" />
        <StatCard label="Ledger entries" value={formatNumber(total)} hint="Matching current filters" icon={<History />} tone="sky" />
      </div>

      <UrlFilters
        filters={[
          { key: "workspace", label: "Workspaces", options: workspaces.map((w) => ({ value: w.id, label: w.name })) },
          {
            key: "type",
            label: "Types",
            options: [
              { value: "USAGE", label: "AI usage" },
              { value: "TOPUP", label: "Top-up" },
              { value: "GRANT", label: "Free grant" },
              { value: "ADMIN_GRANT", label: "Admin grant" },
              { value: "ADMIN_DEDUCT", label: "Admin deduct" },
            ],
          },
        ]}
      />

      {transactions.length === 0 ? (
        <EmptyState icon={<History />} title="No ledger entries match these filters" />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Workspace</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Bucket</TableHead>
                <TableHead>Note</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactions.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(t.createdAt)}</TableCell>
                  <TableCell>
                    <Link href={`/admin/workspaces/${t.workspace.id}`} className="font-medium hover:underline">
                      {t.workspace.name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <CreditTxBadge type={t.type} />
                  </TableCell>
                  <TableCell>
                    <Badge variant="muted">{t.bucket}</Badge>
                  </TableCell>
                  <TableCell className="max-w-[300px] truncate text-xs" title={t.note ?? undefined}>
                    {t.note ?? "—"}
                  </TableCell>
                  <TableCell className="text-xs">{t.actor ? <span title={t.actor.email}>{t.actor.name}</span> : <span className="text-muted-foreground">System</span>}</TableCell>
                  <TableCell className={`text-right font-semibold tabular-nums ${t.amount < 0 ? "text-rose-400" : "text-emerald-400"}`}>
                    {t.amount > 0 ? "+" : ""}
                    {formatNumber(t.amount)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination page={filters.page} pageSize={PAGE_SIZE} total={total} basePath="/admin/credits" params={{ workspace: filters.workspace, type: filters.type }} />
        </Card>
      )}
    </div>
  );
}
