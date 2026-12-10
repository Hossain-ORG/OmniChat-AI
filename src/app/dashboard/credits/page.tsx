import { CheckCircle2, Clock, Coins, Gift, Info, TrendingDown, Wallet, XCircle } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { totalCredits } from "@/lib/credits";
import { getI18n } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { merchantCreditFilterSchema } from "@/lib/validations/admin";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { CreditTxBadge } from "@/components/shared/status-badges";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { BuyCreditsCard } from "@/components/merchant/buy-credits-card";
import { CancelTopupButton } from "@/components/merchant/cancel-topup-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Credits" };
const PAGE_SIZE = 10;

export default async function CreditsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { workspace } = await requireWorkspace();
  const sp = await searchParams;
  const filters = merchantCreditFilterSchema.parse(sp);
  const { lang, t } = await getI18n();
  const bn = lang === "bn";
  const c = t.credits;
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);
  const since30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const topupPage = Math.max(1, Number.parseInt(sp.topupPage ?? "1", 10) || 1);

  const where: Prisma.CreditTransactionWhereInput = {
    workspaceId: workspace.id,
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.bucket ? { bucket: filters.bucket } : {}),
  };

  const [ledger, ledgerTotal, used30, billingSetting, activePackages, topupRequests, topupTotal] = await Promise.all([
    prisma.creditTransaction.findMany({ where, orderBy: { createdAt: "desc" }, take: PAGE_SIZE, skip: (filters.page - 1) * PAGE_SIZE }),
    prisma.creditTransaction.count({ where }),
    prisma.creditTransaction.aggregate({ where: { workspaceId: workspace.id, type: "USAGE", createdAt: { gte: since30 } }, _sum: { amount: true } }),
    prisma.platformBillingSetting.findUnique({ where: { id: "default" } }),
    prisma.creditPackage.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { amountBdt: "asc" }], select: { id: true, name: true, amountBdt: true, credits: true } }),
    prisma.creditTopupRequest.findMany({
      where: { workspaceId: workspace.id },
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (topupPage - 1) * PAGE_SIZE,
    }),
    prisma.creditTopupRequest.count({ where: { workspaceId: workspace.id } }),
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

      <BuyCreditsCard
        bkashNumber={billingSetting?.bkashNumber ?? null}
        bkashNote={billingSetting?.bkashNote ?? null}
        packages={activePackages}
        lang={lang}
      />

      {topupRequests.length > 0 && (
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>{bn ? "টপ-আপ রিকোয়েস্টসমূহ" : "Top-up requests"}</CardTitle>
          </CardHeader>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{bn ? "সময়" : "When"}</TableHead>
                  <TableHead>{bn ? "প্যাকেজ" : "Package"}</TableHead>
                  <TableHead>{bn ? "TrxID" : "TrxID"}</TableHead>
                  <TableHead className="text-right">{bn ? "টাকা / ক্রেডিট" : "Amount / Credits"}</TableHead>
                  <TableHead>{bn ? "স্ট্যাটাস" : "Status"}</TableHead>
                  <TableHead className="text-right">{bn ? "অ্যাকশন" : "Action"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {topupRequests.map((req) => (
                  <TableRow key={req.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(req.createdAt)}</TableCell>
                    <TableCell className="text-sm">{req.packageName}</TableCell>
                    <TableCell>
                      <span className="font-mono text-xs font-semibold text-pink-300">{req.transactionId}</span>
                      {req.senderNumber && <p className="text-xs text-muted-foreground">{req.senderNumber}</p>}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <span className="font-semibold text-white">{money(req.amountBdt)}</span>
                      <p className="text-xs text-emerald-400">
                        +{n(req.credits)} {bn ? "ক্রেডিট" : "credits"}
                      </p>
                    </TableCell>
                    <TableCell>
                      {req.status === "PENDING" ? (
                        <Badge variant="warning">
                          <Clock /> {bn ? "যাচাই চলছে" : "Pending"}
                        </Badge>
                      ) : req.status === "APPROVED" ? (
                        <Badge variant="success">
                          <CheckCircle2 /> {bn ? "অ্যাপ্রুভড" : "Approved"}
                        </Badge>
                      ) : (
                        <Badge variant="destructive">
                          <XCircle /> {bn ? "বাতিল" : "Rejected"}
                        </Badge>
                      )}
                      {req.adminNote && <p className="mt-1 text-xs text-muted-foreground">{req.adminNote}</p>}
                    </TableCell>
                    <TableCell className="text-right">
                      {req.status === "PENDING" ? (
                        <CancelTopupButton requestId={req.id} transactionId={req.transactionId} lang={lang} />
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {topupTotal > PAGE_SIZE && (
            <Pagination
              lang={lang}
              page={topupPage}
              pageSize={PAGE_SIZE}
              total={topupTotal}
              basePath="/dashboard/credits"
              pageParam="topupPage"
              params={{ type: filters.type, bucket: filters.bucket }}
            />
          )}
        </Card>
      )}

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
              { value: "ADMIN_GRANT", label: bn ? "অ্যাডমিন গ্রান্ট" : "Admin grant" },
              { value: "ADMIN_DEDUCT", label: bn ? "অ্যাডমিন কর্তন" : "Admin deduct" },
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

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>{c.ledger}</CardTitle>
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
                        <CreditTxBadge type={tx.type} lang={lang} />
                      </TableCell>
                      <TableCell className="max-w-[340px] truncate text-slate-300">
                        {tx.note === "AI test chat (Sandbox)"
                          ? bn
                            ? "AI পরীক্ষা চ্যাট (টেস্ট)"
                            : "AI test chat (Sandbox)"
                          : (tx.note ?? "—")}
                      </TableCell>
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
