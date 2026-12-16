import Link from "next/link";
import { Coins, History, MinusCircle, PlusCircle } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireSuperAdmin } from "@/lib/auth";
import { getLang, pageTitle } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { CREDIT_COSTS } from "@/lib/credit-costs";
import { prisma } from "@/lib/prisma";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { adminCreditLogFilterSchema } from "@/lib/validations/admin";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { CreditTxBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TABLE_PAGE_SIZE as PAGE_SIZE } from "@/lib/pagination";

export const generateMetadata = pageTitle("Credit audit log", "ক্রেডিট অডিট লগ");

export default async function AdminCreditsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireSuperAdmin();
  const [filters, lang] = await Promise.all([adminCreditLogFilterSchema.parse(await searchParams), getLang()]);
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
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
      <PageHeader
        eyebrow={bn ? "সিস্টেম হেলথ" : "System health"}
        title={bn ? "ক্রেডিট অডিট লগ" : "Credit audit log"}
        description={
          bn
            ? "সব ওয়ার্কস্পেসের প্রতিটি ক্রেডিট লেনদেন — AI ব্যবহার, টপ-আপ এবং অ্যাডমিন সমন্বয়।"
            : "Every credit movement across all workspaces — AI usage, top-ups and admin adjustments."
        }
      />

      <StatGrid cols={4} className="mb-6">
        <StatCard
          label={bn ? "ইস্যু করা ক্রেডিট" : "Credits issued"}
          value={n(issued)}
          hint={bn ? "ফ্রি গ্রান্ট, টপ-আপ ও অ্যাডমিন গ্রান্ট" : "Free grants, top-ups & admin grants"}
          icon={<PlusCircle />}
          tone="emerald"
        />
        <StatCard
          label={bn ? "AI-তে ব্যবহৃত" : "Consumed by AI"}
          value={n(-sumOf("USAGE"))}
          hint={
            bn
              ? `টেক্সট ${n(CREDIT_COSTS.TEXT)} · ছবি ${n(CREDIT_COSTS.IMAGE)} · ভয়েস ${n(CREDIT_COSTS.VOICE)} ক্রেডিট`
              : `${CREDIT_COSTS.TEXT} text · ${CREDIT_COSTS.IMAGE} image · ${CREDIT_COSTS.VOICE} voice credits`
          }
          icon={<Coins />}
          tone="amber"
        />
        <StatCard label={bn ? "অ্যাডমিন কর্তৃক কর্তন" : "Admin deductions"} value={n(-sumOf("ADMIN_DEDUCT"))} icon={<MinusCircle />} tone="rose" />
        <StatCard
          label={bn ? "লেজার এন্ট্রি" : "Ledger entries"}
          value={n(total)}
          hint={bn ? "বর্তমান ফিল্টার অনুযায়ী" : "Matching current filters"}
          icon={<History />}
          tone="sky"
        />
      </StatGrid>

      <UrlFilters
        lang={lang}
        filters={[
          { key: "workspace", label: bn ? "ওয়ার্কস্পেস" : "Workspaces", options: workspaces.map((w) => ({ value: w.id, label: w.name })) },
          {
            key: "type",
            label: bn ? "ধরন" : "Types",
            options: [
              { value: "USAGE", label: bn ? "AI ব্যবহার" : "AI usage" },
              { value: "TOPUP", label: bn ? "টপ-আপ" : "Top-up" },
              { value: "GRANT", label: bn ? "ফ্রি গ্রান্ট" : "Free grant" },
              { value: "ADMIN_GRANT", label: bn ? "অ্যাডমিন গ্রান্ট" : "Admin grant" },
              { value: "ADMIN_DEDUCT", label: bn ? "অ্যাডমিন কর্তন" : "Admin deduct" },
            ],
          },
        ]}
      />

      {transactions.length === 0 ? (
        <EmptyState icon={<History />} title={bn ? "এই ফিল্টারে কোনো লেজার এন্ট্রি নেই" : "No ledger entries match these filters"} />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{bn ? "সময়" : "When"}</TableHead>
                <TableHead>{bn ? "ওয়ার্কস্পেস" : "Workspace"}</TableHead>
                <TableHead>{bn ? "ধরন" : "Type"}</TableHead>
                <TableHead>{bn ? "বাকেট" : "Bucket"}</TableHead>
                <TableHead>{bn ? "নোট" : "Note"}</TableHead>
                <TableHead>{bn ? "কে করেছেন" : "Actor"}</TableHead>
                <TableHead className="text-right">{bn ? "পরিমাণ" : "Amount"}</TableHead>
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
                    <CreditTxBadge type={t.type} lang={lang} />
                  </TableCell>
                  <TableCell>
                    <Badge variant="muted">{t.bucket}</Badge>
                  </TableCell>
                  <TableCell className="max-w-[300px] truncate text-xs" title={t.note ?? undefined}>
                    {t.note ?? "—"}
                  </TableCell>
                  <TableCell className="text-xs">{t.actor ? <span title={t.actor.email}>{t.actor.name}</span> : <span className="text-muted-foreground">{bn ? "সিস্টেম" : "System"}</span>}</TableCell>
                  <TableCell className={`text-right font-semibold tabular-nums ${t.amount < 0 ? "text-rose-400" : "text-emerald-400"}`}>
                    {t.amount > 0 ? "+" : ""}
                    {n(t.amount)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination lang={lang} page={filters.page} pageSize={PAGE_SIZE} total={total} basePath="/admin/credits" params={{ workspace: filters.workspace, type: filters.type }} />
        </Card>
      )}
    </div>
  );
}
