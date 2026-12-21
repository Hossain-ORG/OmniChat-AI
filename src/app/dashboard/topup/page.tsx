import { localizePackages } from "@/lib/i18n";
import { canEditModule } from "@/lib/permissions";
import { AlertTriangle, Ban, CheckCircle2, Clock, Coins, Gift, Hourglass, TrendingDown, Wallet, XCircle } from "lucide-react";
import { requireModule } from "@/lib/auth";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { needsReview } from "@/lib/credit-orders";
import { totalCredits } from "@/lib/credits";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { BuyCreditsModal } from "@/components/merchant/buy-credits-card";
import { MerchantTopupActions } from "@/components/merchant/cancel-topup-button";
import { CancelCreditOrderButton, CheckCreditOrderButton } from "@/components/merchant/credit-order-actions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TABLE_PAGE_SIZE as PAGE_SIZE, parsePage } from "@/lib/pagination";

/** Opening a checkout can wait up to a minute for the payment gateway to wake up. */
export const maxDuration = 90;
export const generateMetadata = pageTitle("Top-up", "টপ-আপ");

export default async function TopupPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { workspace, access } = await requireModule("billing");
  const canEdit = canEditModule(access, "billing");
  const sp = await searchParams;
  const { lang, t } = await getI18n();
  const bn = lang === "bn";
  const c = t.credits;
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);
  const since30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const page = parsePage(sp.page);

  await prisma.creditTopupRequest.updateMany({
    where: { workspaceId: workspace.id, status: { in: ["APPROVED", "REJECTED"] }, seenByUser: false },
    data: { seenByUser: true },
  });

  const [used30, activePackages, topupRequests, topupTotal, openOrders] = await Promise.all([
    prisma.creditTransaction.aggregate({
      where: { workspaceId: workspace.id, type: "USAGE", createdAt: { gte: since30 } },
      _sum: { amount: true },
    }),
    prisma.creditPackage.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { amountBdt: "asc" }],
      select: { id: true, name: true, nameEn: true, amountBdt: true, credits: true },
    }),
    prisma.creditTopupRequest.findMany({
      where: { workspaceId: workspace.id },
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    prisma.creditTopupRequest.count({ where: { workspaceId: workspace.id } }),
    // Checkouts that were opened but never paid. Paid ones are already in the history below.
    prisma.creditOrder.findMany({
      where: {
        workspaceId: workspace.id,
        status: { not: "PAID" },
        paymentIds: { isEmpty: false },
        createdAt: { gte: since30 },
      },
      orderBy: { updatedAt: "desc" },
      take: 20,
    }),
  ]);

  /** A checkout still open for this long without an answer from the gateway is shown as unfinished. */
  const OPEN_FOR_MS = 30 * 60 * 1000;
  const orderBadge = (o: (typeof openOrders)[number]) =>
    needsReview(o) ? (
      <Badge variant="warning">
        <AlertTriangle /> {bn ? "যাচাই চলছে" : "Being checked"}
      </Badge>
    ) : o.status === "CANCELLED" ? (
      <Badge variant="destructive">
        <Ban /> {bn ? "বাতিল" : "Cancelled"}
      </Badge>
    ) : o.status === "EXPIRED" ? (
      <Badge variant="muted">
        <Hourglass /> {bn ? "সময় শেষ" : "Expired"}
      </Badge>
    ) : Date.now() - o.updatedAt.getTime() < OPEN_FOR_MS ? (
      <Badge variant="info">
        <Clock /> {bn ? "অপেক্ষমাণ" : "Waiting"}
      </Badge>
    ) : (
      <Badge variant="muted">
        <Clock /> {bn ? "অসম্পূর্ণ" : "Not completed"}
      </Badge>
    );

  const total = totalCredits(workspace);

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow={bn ? "বিলিং" : "Billing"}
        title={bn ? "ক্রেডিট টপ-আপ" : "Credit Top-up"}
        description={
          bn
            ? "বিকাশ, নগদ বা রকেটে পেমেন্ট করে ক্রেডিট কিনুন। পেমেন্ট কনফার্ম হলেই ক্রেডিট নিজে থেকে যোগ হবে।"
            : "Buy credits with bKash, Nagad or Rocket. They are added automatically once the payment is confirmed."
        }
        actions={
          canEdit ? (
            <BuyCreditsModal
              enabled={env.rfcpayEnabled}
              packages={localizePackages(activePackages, lang)}
              lang={lang}
            />
          ) : undefined
        }
      />

      <StatGrid cols={4}>
        <StatCard
          label={c.balance}
          value={<span className={total === 0 ? "text-rose-400" : undefined}>{n(total)}</span>}
          icon={<Wallet />}
          tone={total === 0 ? "rose" : "brand"}
        />
        <StatCard label={c.free} value={n(workspace.freeCredits)} icon={<Gift />} tone="emerald" />
        <StatCard label={c.paid} value={n(workspace.paidCredits)} icon={<Coins />} tone="violet" />
        <StatCard label={c.used30} value={n(-(used30._sum.amount ?? 0))} icon={<TrendingDown />} tone="amber" />
      </StatGrid>

      {openOrders.length > 0 && (
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>{bn ? "অসম্পূর্ণ পেমেন্ট" : "Unfinished payments"}</CardTitle>
            <p className="text-sm text-muted-foreground">
              {bn
                ? "যে পেমেন্টগুলো শুরু হয়েছিল কিন্তু শেষ হয়নি (গত ৩০ দিন)। টাকা পাঠিয়ে থাকলে আবার না পাঠিয়ে \"আবার চেক করুন\" চাপুন।"
                : "Payments that were started but not finished (last 30 days). If you already sent the money, press \"Check again\" instead of paying twice."}
            </p>
          </CardHeader>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{bn ? "সময়" : "When"}</TableHead>
                  <TableHead>{bn ? "প্যাকেজ" : "Package"}</TableHead>
                  <TableHead className="text-right">{bn ? "টাকা / ক্রেডিট" : "Amount / Credits"}</TableHead>
                  <TableHead>{bn ? "স্ট্যাটাস" : "Status"}</TableHead>
                  <TableHead className="text-right">{bn ? "অ্যাকশন" : "Action"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {openOrders.map((o) => {
                  const samePkg = activePackages.find(
                    (p) => p.id === o.packageId && p.amountBdt === o.amountBdt && p.credits === o.credits,
                  );
                  const flagged = needsReview(o);
                  return (
                    <TableRow key={o.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatDateTime(o.updatedAt)}
                      </TableCell>
                      <TableCell className="text-sm text-slate-200">{o.packageName}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        <span className="font-semibold text-white">{money(o.amountBdt)}</span>
                        <p className="text-xs text-muted-foreground">
                          {n(o.credits)} {bn ? "ক্রেডিট" : "credits"}
                        </p>
                      </TableCell>
                      <TableCell>
                        {orderBadge(o)}
                        {o.resolvedNote && !flagged && (
                          <p className="mt-1 max-w-[220px] text-[11px] text-muted-foreground" title={o.resolvedNote}>
                            {o.resolvedNote}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {flagged ? (
                          <span className="text-xs text-amber-300">
                            {bn ? "আবার টাকা পাঠাবেন না, সাপোর্টে যোগাযোগ করুন" : "Don't pay again; contact support"}
                          </span>
                        ) : (
                          <div className="flex items-center justify-end gap-1">
                            <CheckCreditOrderButton orderId={o.id} lang={lang} />
                            {canEdit && o.status === "PENDING" && (
                              <CancelCreditOrderButton
                                orderId={o.id}
                                summary={`${o.packageName} · ${money(o.amountBdt)}`}
                                lang={lang}
                              />
                            )}
                            {canEdit && samePkg && (
                              <BuyCreditsModal
                                small
                                enabled={env.rfcpayEnabled}
                                packages={localizePackages([samePkg], lang)}
                                orderId={o.id}
                                triggerLabel={bn ? "আবার পে করুন" : "Pay again"}
                                lang={lang}
                              />
                            )}
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>{bn ? "টপ-আপ হিস্ট্রি" : "Top-up history"}</CardTitle>
        </CardHeader>
        {topupRequests.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={<Wallet />}
              title={bn ? "এখনো কোনো টপ-আপ নেই" : "No top-ups yet"}
            />
          </CardContent>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{bn ? "সময়" : "When"}</TableHead>
                    <TableHead>TrxID</TableHead>
                    <TableHead>{bn ? "ফোন নম্বর" : "Phone"}</TableHead>
                    <TableHead className="text-right">{bn ? "টাকা / ক্রেডিট" : "Amount / Credits"}</TableHead>
                    <TableHead>{bn ? "স্ট্যাটাস" : "Status"}</TableHead>
                    <TableHead className="text-right">{bn ? "অ্যাকশন" : "Action"}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {topupRequests.map((req) => (
                    <TableRow key={req.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatDateTime(req.createdAt)}
                      </TableCell>
                      <TableCell>
                        <span className="font-mono text-xs font-semibold text-pink-300">{req.transactionId}</span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs text-slate-300">
                        {req.senderNumber || "—"}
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
                      </TableCell>
                      <TableCell className="text-right">
                        <MerchantTopupActions
                          requestId={req.id}
                          status={req.status}
                          packageName={req.packageName}
                          transactionId={req.transactionId}
                          senderNumber={req.senderNumber}
                          amountBdt={req.amountBdt}
                          credits={req.credits}
                          createdAt={req.createdAt.toISOString()}
                          adminNote={req.adminNote}
                          lang={lang}
                          readOnly={!canEdit}
                        />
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
              total={topupTotal}
              basePath="/dashboard/topup"
              params={{}}
            />
          </>
        )}
      </Card>
    </div>
  );
}
