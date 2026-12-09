import { Coins, Gift, Info, TrendingDown, Wallet } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { totalCredits } from "@/lib/credits";
import { getI18n } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { merchantCreditFilterSchema } from "@/lib/validations/admin";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { CreditTxBadge } from "@/components/shared/status-badges";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Credits" };
const PAGE_SIZE = 25;

export default async function CreditsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { workspace } = await requireWorkspace();
  const filters = merchantCreditFilterSchema.parse(await searchParams);
  const { lang, t } = await getI18n();
  const c = t.credits;
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const since30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const where: Prisma.CreditTransactionWhereInput = {
    workspaceId: workspace.id,
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.bucket ? { bucket: filters.bucket } : {}),
  };

  const [ledger, ledgerTotal, used30] = await Promise.all([
    prisma.creditTransaction.findMany({ where, orderBy: { createdAt: "desc" }, take: PAGE_SIZE, skip: (filters.page - 1) * PAGE_SIZE }),
    prisma.creditTransaction.count({ where }),
    prisma.creditTransaction.aggregate({ where: { workspaceId: workspace.id, type: "USAGE", createdAt: { gte: since30 } }, _sum: { amount: true } }),
  ]);
  const total = totalCredits(workspace);

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader eyebrow={c.eyebrow} title={c.title} description={c.sub} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={c.balance} value={<span className={total === 0 ? "text-rose-400" : undefined}>{n(total)}</span>} icon={<Wallet />} tone={total === 0 ? "rose" : "brand"} />
        <StatCard label={c.free} value={n(workspace.freeCredits)} icon={<Gift />} tone="emerald" />
        <StatCard label={c.paid} value={n(workspace.paidCredits)} icon={<Coins />} tone="violet" />
        <StatCard label={c.used30} value={n(-(used30._sum.amount ?? 0))} icon={<TrendingDown />} tone="amber" />
      </div>

      <UrlFilters
        filters={[
          {
            key: "type",
            label: "Types",
            options: [
              { value: "USAGE", label: "AI usage" },
              { value: "BONUS", label: "Welcome bonus" },
              { value: "TOPUP", label: "Top-up" },
              { value: "GRANT", label: "Free grant" },
              { value: "ADMIN_GRANT", label: "Admin grant" },
              { value: "ADMIN_DEDUCT", label: "Admin deduct" },
            ],
          },
          {
            key: "bucket",
            label: "Buckets",
            options: [
              { value: "FREE", label: "Free credits" },
              { value: "PAID", label: "Paid credits" },
            ],
          },
        ]}
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>{c.ledger}</CardTitle>
            <CardDescription>{c.ledgerSub}</CardDescription>
          </CardHeader>
          {ledger.length === 0 ? (
            <CardContent>
              <EmptyState icon={<Coins />} title={c.empty} />
            </CardContent>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{c.when}</TableHead>
                    <TableHead>{c.type}</TableHead>
                    <TableHead>{c.note}</TableHead>
                    <TableHead className="text-right">{c.amount}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ledger.map((tx) => (
                    <TableRow key={tx.id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(tx.createdAt)}</TableCell>
                      <TableCell>
                        <CreditTxBadge type={tx.type} />
                      </TableCell>
                      <TableCell className="max-w-[340px] truncate text-slate-300">{tx.note ?? "—"}</TableCell>
                      <TableCell className={`text-right font-semibold tabular-nums ${tx.amount < 0 ? "text-rose-400" : "text-emerald-400"}`}>
                        {tx.amount > 0 ? "+" : ""}
                        {n(tx.amount)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pagination
                page={filters.page}
                pageSize={PAGE_SIZE}
                total={ledgerTotal}
                basePath="/dashboard/credits"
                params={{ type: filters.type, bucket: filters.bucket }}
              />
            </>
          )}
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Info className="h-4 w-4 text-[#7db4ff]" /> {c.how}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-slate-400">
            <p>{c.howBody}</p>
            <p>{t.bar.creditsHint}</p>
            <p className="rounded-lg border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-amber-100">{c.topup}</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
