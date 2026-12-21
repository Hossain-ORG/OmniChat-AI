import Link from "next/link";
import { ArrowLeft, CheckCircle2, Clock, Wallet, XCircle } from "lucide-react";
import { requireModule } from "@/lib/auth";
import { canEditModule } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { MerchantTopupActions } from "@/components/merchant/cancel-topup-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TABLE_PAGE_SIZE as PAGE_SIZE, parsePage } from "@/lib/pagination";

export const generateMetadata = pageTitle("Top-up history", "টপ-আপ হিস্ট্রি");

/** Every top-up of this business (paid RFC Pay checkouts and older manual requests), newest first. */
export default async function TopupHistoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { workspace, access } = await requireModule("billing");
  const canEdit = canEditModule(access, "billing");
  const sp = await searchParams;
  const { lang } = await getI18n();
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);
  const page = parsePage(sp.page);

  // Opening the history counts as having seen approved/rejected top-ups (clears the sidebar badge).
  await prisma.creditTopupRequest.updateMany({
    where: { workspaceId: workspace.id, status: { in: ["APPROVED", "REJECTED"] }, seenByUser: false },
    data: { seenByUser: true },
  });

  const [topupRequests, topupTotal] = await Promise.all([
    prisma.creditTopupRequest.findMany({
      where: { workspaceId: workspace.id },
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    prisma.creditTopupRequest.count({ where: { workspaceId: workspace.id } }),
  ]);

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow={bn ? "বিলিং" : "Billing"}
        title={bn ? "টপ-আপ হিস্ট্রি" : "Top-up history"}
        description={
          bn
            ? `এই বিজনেসের সব টপ-আপ, নতুনগুলো আগে।${topupTotal > 0 ? ` মোট ${n(topupTotal)}টি।` : ""}`
            : `Every top-up of this business, newest first.${topupTotal > 0 ? ` ${n(topupTotal)} in total.` : ""}`
        }
        actions={
          <Button asChild variant="outline" className="gap-2">
            <Link href="/dashboard/topup">
              <ArrowLeft className="h-4 w-4" />
              {bn ? "টপ-আপ পেজ" : "Top-up page"}
            </Link>
          </Button>
        }
      />

      <Card className="overflow-hidden">
        {topupRequests.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={<Wallet />}
              title={bn ? "এখনো কোনো টপ-আপ নেই" : "No top-ups yet"}
              description={
                bn ? "ক্রেডিট কিনলে প্রতিটা পেমেন্ট এখানে দেখা যাবে।" : "Every credit purchase shows up here."
              }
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
              basePath="/dashboard/topup/history"
              params={{}}
            />
          </>
        )}
      </Card>
    </div>
  );
}
