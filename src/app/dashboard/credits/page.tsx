import { canEditModule } from "@/lib/permissions";
import { CreditsInfoButton } from "@/components/merchant/credits-info-button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { CreditTxBadge } from "@/components/shared/status-badges";
import { UrlFilters } from "@/components/shared/url-filters";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireModule } from "@/lib/auth";
import { totalCredits } from "@/lib/credits";
import { localDigits } from "@/lib/i18n";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { merchantCreditFilterSchema } from "@/lib/validations/admin";
import type { Prisma } from "@prisma/client";
import { Coins, Gift, TrendingDown, Wallet } from "lucide-react";
import Link from "next/link";
import { TABLE_PAGE_SIZE as PAGE_SIZE } from "@/lib/pagination";

export const generateMetadata = pageTitle("Credit history", "ক্রেডিটের হিসাব");

export default async function CreditsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { workspace, access } = await requireModule("billing");
  const sp = await searchParams;
  const filters = merchantCreditFilterSchema.parse(sp);
  const { lang, t } = await getI18n();
  const bn = lang === "bn";
  const c = t.credits;
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const since30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const where: Prisma.CreditTransactionWhereInput = {
    workspaceId: workspace.id,
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.bucket ? { bucket: filters.bucket } : {}),
  };

  const [ledger, ledgerTotal, used30] = await Promise.all([
    prisma.creditTransaction.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (filters.page - 1) * PAGE_SIZE,
    }),
    prisma.creditTransaction.count({ where }),
    prisma.creditTransaction.aggregate({
      where: {
        workspaceId: workspace.id,
        type: "USAGE",
        createdAt: { gte: since30 },
      },
      _sum: { amount: true },
    }),
  ]);
  const total = totalCredits(workspace);

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow={c.eyebrow}
        title={bn ? "ক্রেডিট হিস্ট্রি" : "Credit history"}
        description={c.sub}
        actions={
          canEditModule(access, "billing") ? (
            <Button asChild size="sm" className="gap-1.5">
              <Link href="/dashboard/topup">
                <Wallet className="h-4 w-4" />
                {bn ? "টপ-আপ করুন" : "Top up credits"}
              </Link>
            </Button>
          ) : undefined
        }
      />

      <StatGrid cols={4}>
        <StatCard
          label={c.balance}
          value={
            <span className={total === 0 ? "text-rose-400" : undefined}>
              {n(total)}
            </span>
          }
          icon={<Wallet />}
          tone={total === 0 ? "rose" : "brand"}
        />
        <StatCard
          label={c.free}
          value={n(workspace.freeCredits)}
          icon={<Gift />}
          tone="emerald"
        />
        <StatCard
          label={c.paid}
          value={n(workspace.paidCredits)}
          icon={<Coins />}
          tone="violet"
        />
        <StatCard
          label={c.used30}
          value={n(-(used30._sum.amount ?? 0))}
          icon={<TrendingDown />}
          tone="amber"
        />
      </StatGrid>

      <UrlFilters
        lang={lang}
        filters={[
          {
            key: "type",
            label: bn ? "ধরন" : "Types",
            allLabel: bn ? "সব ধরন" : "All types",
            options: [
              { value: "USAGE", label: bn ? "AI ব্যবহার" : "AI usage" },
              { value: "BONUS", label: bn ? "স্বাগতম বোনাস" : "Welcome bonus" },
              { value: "TOPUP", label: bn ? "টপ-আপ" : "Top-up" },
              { value: "GRANT", label: bn ? "ফ্রি ক্রেডিট" : "Free grant" },
              {
                value: "ADMIN_GRANT",
                label: bn ? "অ্যাডমিন গ্রান্ট" : "Admin grant",
              },
              {
                value: "ADMIN_DEDUCT",
                label: bn ? "অ্যাডমিন কর্তন" : "Admin deduct",
              },
            ],
          },
          {
            key: "bucket",
            label: bn ? "ক্রেডিট ধরন" : "Buckets",
            allLabel: bn ? "সব ক্রেডিট" : "All buckets",
            options: [
              { value: "FREE", label: bn ? "ফ্রি ক্রেডিট" : "Free credits" },
              { value: "PAID", label: bn ? "পেইড ক্রেডিট" : "Paid credits" },
            ],
          },
        ]}
      />

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
          <CardTitle>{c.ledger}</CardTitle>
          <CreditsInfoButton
            title={c.how}
            body={c.howBody}
            hint={t.bar.creditsHint}
          />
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
                  <TableHead className="max-sm:hidden">{c.note}</TableHead>
                  <TableHead className="text-right">{c.amount}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ledger.map((tx) => (
                  <TableRow key={tx.id}>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDateTime(tx.createdAt)}
                    </TableCell>
                    <TableCell>
                      <CreditTxBadge type={tx.type} lang={lang} />
                    </TableCell>
                    <TableCell className="max-w-[560px] truncate text-slate-300 max-sm:hidden">
                      {tx.note === "AI test chat (Sandbox)"
                        ? bn
                          ? "AI পরীক্ষা চ্যাট (টেস্ট)"
                          : "AI test chat (Sandbox)"
                        : (tx.note ?? "—")}
                    </TableCell>
                    <TableCell
                      className={`text-right font-semibold tabular-nums ${tx.amount < 0 ? "text-rose-400" : "text-emerald-400"}`}
                    >
                      {tx.amount > 0 ? "+" : ""}
                      {n(tx.amount)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination
              lang={lang}
              page={filters.page}
              pageSize={PAGE_SIZE}
              total={ledgerTotal}
              basePath="/dashboard/credits"
              params={{ type: filters.type, bucket: filters.bucket }}
            />
          </>
        )}
      </Card>
    </div>
  );
}
