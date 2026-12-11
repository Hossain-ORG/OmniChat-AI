import Link from "next/link";
import { CheckCircle2, Clock, CreditCard, Wallet, XCircle } from "lucide-react";
import type { Prisma, TopupRequestStatus } from "@prisma/client";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getLang } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { TopupReviewActions } from "@/components/admin/topup-review-actions";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const dynamic = "force-dynamic";
export const metadata = { title: "Top-up requests" };
const PAGE_SIZE = 10;

export default async function AdminTopupsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireSuperAdmin();
  const [sp, lang] = await Promise.all([searchParams, getLang()]);
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);

  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const statusFilter =
    sp.status === "PENDING" || sp.status === "APPROVED" || sp.status === "REJECTED"
      ? (sp.status as TopupRequestStatus)
      : undefined;
  const q = sp.q?.trim() || "";

  const where: Prisma.CreditTopupRequestWhereInput = {
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(q
      ? {
          OR: [
            { transactionId: { contains: q, mode: "insensitive" } },
            { senderNumber: { contains: q, mode: "insensitive" } },
            { workspace: { name: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [requests, totalRequests, pendingCount, approvedStats] = await Promise.all([
    prisma.creditTopupRequest.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
      include: {
        workspace: { select: { id: true, name: true } },
        user: { select: { name: true, email: true } },
        reviewedBy: { select: { name: true } },
      },
    }),
    prisma.creditTopupRequest.count({ where }),
    prisma.creditTopupRequest.count({ where: { status: "PENDING" } }),
    prisma.creditTopupRequest.aggregate({
      where: { status: "APPROVED" },
      _sum: { amountBdt: true, credits: true },
      _count: true,
    }),
  ]);

  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow={bn ? "সুপার অ্যাডমিন" : "Super Admin"}
        title={bn ? "টপ-আপ রিকোয়েস্টসমূহ" : "Top-up requests"}
        description={
          bn
            ? "মার্চেন্টদের পাঠানো বিকাশ Transaction ID (TrxID) মিলিয়ে দেখে পেমেন্ট অ্যাপ্রুভ বা বাতিল করুন।"
            : "Verify merchant bKash Transaction IDs (TrxID) and approve or reject credit top-up requests."
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label={bn ? "পেন্ডিং রিকোয়েস্ট" : "Pending requests"}
          value={n(pendingCount)}
          hint={bn ? "যাচাইয়ের অপেক্ষায়" : "Waiting for TrxID verification"}
          icon={<Clock />}
          tone={pendingCount > 0 ? "amber" : "emerald"}
        />
        <StatCard
          label={bn ? "মোট অ্যাপ্রুভড আয়" : "Total approved revenue"}
          value={money(approvedStats._sum.amountBdt ?? 0)}
          hint={bn ? `${n(approvedStats._count)}টি সফল টপ-আপ` : `${n(approvedStats._count)} approved top-ups`}
          icon={<Wallet />}
          tone="emerald"
        />
        <StatCard
          label={bn ? "বিক্রিত পেইড ক্রেডিট" : "Paid credits sold"}
          value={n(approvedStats._sum.credits ?? 0)}
          hint={bn ? "সব অ্যাপ্রুভড রিকোয়েস্ট থেকে" : "Across all approved top-ups"}
          icon={<CreditCard />}
          tone="violet"
        />
      </div>

      <UrlFilters
        lang={lang}
        searchKey="q"
        searchPlaceholder={bn ? "TrxID, বিকাশ নম্বর বা শপের নাম খুঁজুন…" : "Search TrxID, sender or workspace…"}
        filters={[
          {
            key: "status",
            label: bn ? "স্ট্যাটাস" : "Status",
            options: [
              { value: "PENDING", label: bn ? "পেন্ডিং" : "Pending" },
              { value: "APPROVED", label: bn ? "অ্যাপ্রুভড" : "Approved" },
              { value: "REJECTED", label: bn ? "বাতিল" : "Rejected" },
            ],
          },
        ]}
      />

      {requests.length === 0 ? (
        <EmptyState
          icon={<CreditCard />}
          title={bn ? "কোনো টপ-আপ রিকোয়েস্ট পাওয়া যায়নি" : "No top-up requests found"}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{bn ? "সময়" : "When"}</TableHead>
                  <TableHead>{bn ? "ওয়ার্কস্পেস" : "Workspace"}</TableHead>
                  <TableHead>TrxID</TableHead>
                  <TableHead>{bn ? "ফোন নম্বর" : "Phone"}</TableHead>
                  <TableHead className="text-right">{bn ? "টাকা / ক্রেডিট" : "Amount / Credits"}</TableHead>
                  <TableHead>{bn ? "স্ট্যাটাস" : "Status"}</TableHead>
                  <TableHead className="text-right">{bn ? "অ্যাকশন" : "Action"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {formatDateTime(r.createdAt)}
                    </TableCell>
                    <TableCell>
                      <Link href={`/admin/workspaces/${r.workspace.id}`} className="font-medium text-white hover:underline">
                        {r.workspace.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">{r.user.name}</p>
                    </TableCell>
                    <TableCell>
                      <span className="font-mono text-xs font-semibold text-pink-300">{r.transactionId}</span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs text-slate-300">
                      {r.senderNumber || "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <p className="font-semibold text-white">{money(r.amountBdt)}</p>
                      <p className="text-xs text-emerald-400">
                        +{n(r.credits)} {bn ? "ক্রেডিট" : "credits"}
                      </p>
                    </TableCell>
                    <TableCell>
                      {r.status === "PENDING" ? (
                        <Badge variant="warning">
                          <Clock /> {bn ? "পেন্ডিং" : "Pending"}
                        </Badge>
                      ) : r.status === "APPROVED" ? (
                        <Badge variant="success">
                          <CheckCircle2 /> {bn ? "অ্যাপ্রুভড" : "Approved"}
                        </Badge>
                      ) : (
                        <Badge variant="destructive">
                          <XCircle /> {bn ? "বাতিল" : "Rejected"}
                        </Badge>
                      )}
                      {r.adminNote && (
                        <p className="mt-1 max-w-[180px] truncate text-[11px] text-muted-foreground" title={r.adminNote}>
                          {r.adminNote}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <TopupReviewActions
                        requestId={r.id}
                        status={r.status}
                        workspaceName={r.workspace.name}
                        userName={r.user.name}
                        userEmail={r.user.email}
                        packageName={r.packageName}
                        transactionId={r.transactionId}
                        senderNumber={r.senderNumber}
                        amountBdt={r.amountBdt}
                        credits={r.credits}
                        createdAt={r.createdAt.toISOString()}
                        reviewedAt={r.reviewedAt?.toISOString() ?? null}
                        reviewedByName={r.reviewedBy?.name ?? null}
                        adminNote={r.adminNote}
                        lang={lang}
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
            total={totalRequests}
            basePath="/admin/topups"
            params={{ q: q || undefined, status: statusFilter }}
          />
        </Card>
      )}
    </div>
  );
}
