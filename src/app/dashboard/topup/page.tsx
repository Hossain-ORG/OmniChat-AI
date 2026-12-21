import { localizePackages } from "@/lib/i18n";
import { canEditModule } from "@/lib/permissions";
import { Coins, Gift, TrendingDown, Wallet } from "lucide-react";
import { requireModule } from "@/lib/auth";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { needsReview } from "@/lib/credit-orders";
import { totalCredits } from "@/lib/credits";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { cn, formatDateTime, formatMoney, formatNumber } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { BuyCreditsModal } from "@/components/merchant/buy-credits-card";
import { PaymentHistoryList, type PaymentHistoryRow } from "@/components/merchant/payment-history-list";
import { PaymentStatusBadge, type PaymentStatusKind } from "@/components/merchant/payment-status-badge";
import { MerchantTopupActions } from "@/components/merchant/cancel-topup-button";
import { CancelCreditOrderButton, CheckCreditOrderButton } from "@/components/merchant/credit-order-actions";
import { Card } from "@/components/ui/card";
import { TableCell, TableRow } from "@/components/ui/table";

/** Opening a checkout can wait up to a minute for the payment gateway to wake up. */
export const maxDuration = 90;
export const generateMetadata = pageTitle("Top-up", "টপ-আপ");

/** Newest rows of each kind loaded for the payment list (filtered and paged in the browser). */
const HISTORY_LIMIT = 300;

export default async function TopupPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { workspace, access } = await requireModule("billing");
  const canEdit = canEditModule(access, "billing");
  const { show } = await searchParams;
  const { lang, t } = await getI18n();
  const bn = lang === "bn";
  const c = t.credits;
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);
  const since30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  // Opening this page counts as having seen approved/rejected top-ups (clears the sidebar badge).
  await prisma.creditTopupRequest.updateMany({
    where: { workspaceId: workspace.id, status: { in: ["APPROVED", "REJECTED"] }, seenByUser: false },
    data: { seenByUser: true },
  });

  const topupWhere = { workspaceId: workspace.id };
  // Checkouts that were opened but never paid. A paid one becomes a top-up row, so it isn't listed twice.
  const orderWhere = { workspaceId: workspace.id, status: { not: "PAID" as const }, paymentIds: { isEmpty: false } };

  const [used30, activePackages, topups, orders] = await Promise.all([
    prisma.creditTransaction.aggregate({
      where: { workspaceId: workspace.id, type: "USAGE", createdAt: { gte: since30 } },
      _sum: { amount: true },
    }),
    prisma.creditPackage.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { amountBdt: "asc" }],
      select: { id: true, name: true, nameEn: true, amountBdt: true, credits: true },
    }),
    prisma.creditTopupRequest.findMany({ where: topupWhere, orderBy: { createdAt: "desc" }, take: HISTORY_LIMIT }),
    prisma.creditOrder.findMany({ where: orderWhere, orderBy: { createdAt: "desc" }, take: HISTORY_LIMIT }),
  ]);

  type Row = { kind: "topup"; at: Date; t: (typeof topups)[number] } | { kind: "order"; at: Date; o: (typeof orders)[number] };
  const rows: Row[] = [
    ...topups.map((x) => ({ kind: "topup" as const, at: x.createdAt, t: x })),
    ...orders.map((x) => ({ kind: "order" as const, at: x.createdAt, o: x })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

  /** A checkout still open for this long without an answer from the gateway is shown as unfinished. */
  const OPEN_FOR_MS = 30 * 60 * 1000;
  const orderStatus = (o: (typeof orders)[number]): PaymentStatusKind =>
    needsReview(o)
      ? "checking"
      : o.status === "CANCELLED"
        ? "cancelled"
        : o.status === "EXPIRED"
          ? "expired"
          : Date.now() - o.updatedAt.getTime() < OPEN_FOR_MS
            ? "waiting"
            : "unfinished";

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
            <BuyCreditsModal enabled={env.rfcpayEnabled} packages={localizePackages(activePackages, lang)} lang={lang} />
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

      <Card className="overflow-hidden">
        <PaymentHistoryList
          lang={lang}
          initialShow={show}
          rows={rows.map((row): PaymentHistoryRow => {
            if (row.kind === "topup") {
              const req = row.t;
              return {
                key: `t-${req.id}`,
                kind: "topup",
                node: (
                  <TableRow>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(req.createdAt)}</TableCell>
                    <TableCell>
                      <p className="text-sm text-slate-200">{req.packageName}</p>
                      <p className="mt-0.5 font-mono text-[11px]">
                        <span className="font-semibold text-pink-300">{req.transactionId}</span>
                        {req.senderNumber && <span className="text-muted-foreground"> · {req.senderNumber}</span>}
                      </p>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <span className="font-semibold text-white">{money(req.amountBdt)}</span>
                      <p className={cn("text-xs", req.status === "APPROVED" ? "text-emerald-400" : "text-muted-foreground")}>
                        {req.status === "APPROVED" ? "+" : ""}
                        {n(req.credits)} {bn ? "ক্রেডিট" : "credits"}
                      </p>
                    </TableCell>
                    <TableCell>
                      <PaymentStatusBadge
                        kind={req.status === "PENDING" ? "pending" : req.status === "APPROVED" ? "added" : "rejected"}
                        bn={bn}
                      />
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
                ),
              };
            }

            const o = row.o;
            const samePkg = activePackages.find((p) => p.id === o.packageId && p.amountBdt === o.amountBdt && p.credits === o.credits);
            const flagged = needsReview(o);
            const closed = o.status === "CANCELLED" || o.status === "EXPIRED";
            return {
              key: `o-${o.id}`,
              kind: "order",
              node: (
                <TableRow>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(o.createdAt)}</TableCell>
                  <TableCell>
                    <p className="text-sm text-slate-200">{o.packageName}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{bn ? "পেমেন্ট শেষ হয়নি" : "Payment not finished"}</p>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <span className="font-semibold text-white">{money(o.amountBdt)}</span>
                    <p className="text-xs text-muted-foreground">
                      {n(o.credits)} {bn ? "ক্রেডিট" : "credits"}
                    </p>
                  </TableCell>
                  <TableCell>
                    <PaymentStatusBadge kind={orderStatus(o)} bn={bn} />
                    {o.resolvedNote && !flagged ? (
                      <p className="mt-1 max-w-[220px] text-[11px] text-muted-foreground" title={o.resolvedNote}>
                        {o.resolvedNote}
                      </p>
                    ) : (
                      !flagged &&
                      closed && (
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {o.status === "CANCELLED"
                            ? bn
                              ? "পেমেন্ট হয়নি, বাতিল করা হয়েছে"
                              : "Not paid, cancelled"
                            : bn
                              ? "সময়ের মধ্যে পেমেন্ট হয়নি"
                              : "Not paid in time"}
                        </p>
                      )
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {flagged ? (
                      <span className="text-xs text-amber-300">
                        {bn ? "আবার টাকা পাঠাবেন না, সাপোর্টে যোগাযোগ করুন" : "Don't pay again; contact support"}
                      </span>
                    ) : (
                      <div className="flex items-center justify-end gap-1.5">
                        {/* A closed checkout is rarely paid after all: keep the check, but only as an icon. */}
                        <CheckCreditOrderButton orderId={o.id} lang={lang} iconOnly={closed} />
                        {canEdit && o.status === "PENDING" && (
                          <CancelCreditOrderButton orderId={o.id} summary={`${o.packageName} · ${money(o.amountBdt)}`} lang={lang} />
                        )}
                        {canEdit && samePkg && (
                          <BuyCreditsModal
                            small
                            enabled={env.rfcpayEnabled}
                            packages={localizePackages([{ ...samePkg }], lang)}
                            orderId={o.id}
                            triggerLabel={bn ? "আবার পে করুন" : "Pay again"}
                            lang={lang}
                          />
                        )}
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ),
            };
          })}
        />
      </Card>
    </div>
  );
}
