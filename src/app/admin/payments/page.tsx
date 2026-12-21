import Link from "next/link";
import { AlertTriangle, Ban, CheckCircle2, Clock, Hourglass, ShieldCheck, Wallet } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireSuperAdmin } from "@/lib/auth";
import { needsReview } from "@/lib/credit-orders";
import { prisma } from "@/lib/prisma";
import { getLang, pageTitle } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { CreditOrderAdminActions } from "@/components/admin/credit-order-admin-actions";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TABLE_PAGE_SIZE as PAGE_SIZE, parsePage } from "@/lib/pagination";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("RFC Pay payments", "RFC Pay পেমেন্ট");

const REVIEW: Prisma.CreditOrderWhereInput = { flaggedPaymentIds: { isEmpty: false }, resolvedAt: null };

/** Every credit purchase through RFC Pay, for support cases: find it, check it again, approve or reject it by hand. */
export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireSuperAdmin();
  const [sp, lang] = await Promise.all([searchParams, getLang()]);
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);

  const page = parsePage(sp.page);
  const q = sp.q?.trim() || "";
  const filter = ["review", "open", "closed", "paid", "manual"].includes(sp.status ?? "") ? sp.status! : undefined;
  const filterWhere: Prisma.CreditOrderWhereInput =
    filter === "review"
      ? REVIEW
      : filter === "open"
        ? { status: "PENDING", paymentIds: { isEmpty: false } }
        : filter === "closed"
          ? { status: { in: ["EXPIRED", "CANCELLED"] } }
          : filter === "paid"
            ? { status: "PAID" }
            : filter === "manual"
              ? { resolvedById: { not: null } }
              : // Orders whose checkout never opened (gateway asleep) are noise unless searched for.
                q
                ? {}
                : { OR: [{ paymentIds: { isEmpty: false } }, { status: "PAID" }] };

  const where: Prisma.CreditOrderWhereInput = {
    AND: [
      filterWhere,
      q
        ? {
            OR: [
              { id: q },
              { trxId: { contains: q, mode: "insensitive" } },
              { paymentIds: { has: q } },
              { workspace: { name: { contains: q, mode: "insensitive" } } },
              { user: { email: { contains: q, mode: "insensitive" } } },
              { user: { name: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {},
    ],
  };

  const since7 = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [orders, total, reviewCount, unfinished7, manualCount] = await Promise.all([
    prisma.creditOrder.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
      include: {
        workspace: { select: { id: true, name: true } },
        user: { select: { name: true, email: true } },
        resolvedBy: { select: { name: true } },
      },
    }),
    prisma.creditOrder.count({ where }),
    prisma.creditOrder.count({ where: REVIEW }),
    prisma.creditOrder.count({
      where: { status: { not: "PAID" }, paymentIds: { isEmpty: false }, createdAt: { gte: since7 } },
    }),
    prisma.creditOrder.count({ where: { resolvedById: { not: null } } }),
  ]);

  const statusBadge = (o: (typeof orders)[number]) =>
    needsReview(o) ? (
      <Badge variant="warning">
        <AlertTriangle /> {bn ? "যাচাই দরকার" : "Needs review"}
      </Badge>
    ) : o.status === "PAID" ? (
      <Badge variant="success">
        <CheckCircle2 /> {o.method === "manual" ? (bn ? "হাতে অ্যাপ্রুভড" : "Approved by hand") : bn ? "পেইড" : "Paid"}
      </Badge>
    ) : o.status === "CANCELLED" ? (
      <Badge variant="destructive">
        <Ban /> {o.resolvedAt ? (bn ? "রিজেক্টেড" : "Rejected") : bn ? "বাতিল" : "Cancelled"}
      </Badge>
    ) : o.status === "EXPIRED" ? (
      <Badge variant="muted">
        <Hourglass /> {bn ? "সময় শেষ" : "Expired"}
      </Badge>
    ) : o.paymentIds.length === 0 ? (
      <Badge variant="muted">
        <Clock /> {bn ? "চেকআউট খোলেনি" : "Checkout not opened"}
      </Badge>
    ) : (
      <Badge variant="info">
        <Clock /> {bn ? "অপেক্ষমাণ" : "Pending"}
      </Badge>
    );

  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow={bn ? "সুপার অ্যাডমিন" : "Super Admin"}
        title={bn ? "RFC Pay পেমেন্ট" : "RFC Pay payments"}
        description={
          bn
            ? "অনলাইনে ক্রেডিট কেনার সব অর্ডার। ইউজার সাপোর্টে জানালে এখান থেকে আবার চেক, অ্যাপ্রুভ বা রিজেক্ট করুন। টাকা RFC Pay-তে মেলেনি এমন হলে আগে RFC Pay-তে মিলিয়ে নিন।"
            : "Every online credit purchase. When a customer contacts support, check it again, approve or reject it here. If RFC Pay never matched the money, match it in RFC Pay first."
        }
      />

      <StatGrid cols={3}>
        <StatCard
          label={bn ? "যাচাই দরকার" : "Need review"}
          value={n(reviewCount)}
          hint={bn ? "টাকা এসেছে, ক্রেডিট যায়নি" : "Money arrived, no credits given"}
          icon={<AlertTriangle />}
          tone={reviewCount > 0 ? "rose" : "emerald"}
        />
        <StatCard
          label={bn ? "অসম্পূর্ণ (৭ দিন)" : "Unfinished (7 days)"}
          value={n(unfinished7)}
          hint={bn ? "শুরু হয়েছে কিন্তু পেমেন্ট হয়নি" : "Started but not paid"}
          icon={<Clock />}
          tone="amber"
        />
        <StatCard
          label={bn ? "হাতে সমাধান" : "Settled by hand"}
          value={n(manualCount)}
          hint={bn ? "অ্যাপ্রুভ, রিজেক্ট বা যাচাই বন্ধ" : "Approved, rejected or review closed"}
          icon={<ShieldCheck />}
          tone="violet"
        />
      </StatGrid>

      <UrlFilters
        lang={lang}
        searchKey="q"
        searchPlaceholder={bn ? "শপের নাম, ইমেইল, TrxID বা অর্ডার/পেমেন্ট আইডি…" : "Shop, email, TrxID or order/payment ID…"}
        filters={[
          {
            key: "status",
            label: bn ? "স্ট্যাটাস" : "Status",
            options: [
              { value: "review", label: bn ? "যাচাই দরকার" : "Needs review" },
              { value: "open", label: bn ? "অপেক্ষমাণ" : "Pending" },
              { value: "closed", label: bn ? "বাতিল / সময় শেষ" : "Cancelled / expired" },
              { value: "paid", label: bn ? "পেইড" : "Paid" },
              { value: "manual", label: bn ? "হাতে সমাধান" : "Settled by hand" },
            ],
          },
        ]}
      />

      {orders.length === 0 ? (
        <EmptyState icon={<Wallet />} title={bn ? "কোনো অর্ডার পাওয়া যায়নি" : "No orders found"} />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{bn ? "সময়" : "When"}</TableHead>
                  <TableHead>{bn ? "ওয়ার্কস্পেস" : "Workspace"}</TableHead>
                  <TableHead>{bn ? "প্যাকেজ" : "Package"}</TableHead>
                  <TableHead className="text-right">{bn ? "টাকা / ক্রেডিট" : "Amount / Credits"}</TableHead>
                  <TableHead>{bn ? "স্ট্যাটাস" : "Status"}</TableHead>
                  <TableHead className="text-right">{bn ? "অ্যাকশন" : "Action"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {formatDateTime(o.updatedAt)}
                    </TableCell>
                    <TableCell>
                      <Link href={`/admin/workspaces/${o.workspace.id}`} className="font-medium text-white hover:underline">
                        {o.workspace.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">{o.user.email}</p>
                    </TableCell>
                    <TableCell className="text-sm text-slate-200">
                      {o.packageName}
                      {o.trxId && <p className="font-mono text-xs text-pink-300">{o.trxId}</p>}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <p className="font-semibold text-white">{money(o.amountBdt)}</p>
                      <p className="text-xs text-muted-foreground">
                        {n(o.credits)} {bn ? "ক্রেডিট" : "credits"}
                      </p>
                    </TableCell>
                    <TableCell>
                      {statusBadge(o)}
                      {o.resolvedNote && (
                        <p className="mt-1 max-w-[200px] truncate text-[11px] text-muted-foreground" title={o.resolvedNote}>
                          {o.resolvedBy?.name ? `${o.resolvedBy.name}: ` : ""}
                          {o.resolvedNote}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <CreditOrderAdminActions
                        lang={lang}
                        order={{
                          id: o.id,
                          workspaceName: o.workspace.name,
                          userName: o.user.name,
                          userEmail: o.user.email,
                          packageName: o.packageName,
                          amountBdt: o.amountBdt,
                          credits: o.credits,
                          createdAt: o.createdAt.toISOString(),
                          status: o.status,
                          review: needsReview(o),
                          hasSession: o.paymentIds.length > 0,
                          trxId: o.trxId,
                          resolvedNote: o.resolvedNote,
                          resolvedByName: o.resolvedBy?.name ?? null,
                          resolvedAt: o.resolvedAt?.toISOString() ?? null,
                        }}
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
            total={total}
            basePath="/admin/payments"
            params={{ q: q || undefined, status: filter }}
          />
        </Card>
      )}
    </div>
  );
}
