import Link from "next/link";
import { Building2, Eye } from "lucide-react";
import { Prisma } from "@prisma/client";
import { requireSuperAdmin } from "@/lib/auth";
import { getLang, pageTitle } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { formatDateTime, formatNumber, initials } from "@/lib/utils";
import { computeWorkspaceHealth, getBusinessTypeLabel } from "@/lib/workspace-health";
import { adminWorkspaceFilterSchema } from "@/lib/validations/admin";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { ChannelBadge, WorkspaceStatusBadge } from "@/components/shared/status-badges";
import { WorkspaceRowActions } from "@/components/admin/workspace-actions";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TABLE_PAGE_SIZE as PAGE_SIZE } from "@/lib/pagination";

export const generateMetadata = pageTitle("Workspaces", "ওয়ার্কস্পেস");
const LOW_CREDIT_THRESHOLD = 100;

export default async function AdminWorkspacesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireSuperAdmin();
  const [filters, lang] = await Promise.all([adminWorkspaceFilterSchema.parse(await searchParams), getLang()]);
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);

  // Credit filters compare the SUM of two columns, which Prisma's where API can't express.
  let creditIds: string[] | undefined;
  if (filters.credits === "EMPTY") {
    creditIds = (await prisma.$queryRaw<{ id: string }[]>(Prisma.sql`SELECT id FROM "Workspace" WHERE "freeCredits" + "paidCredits" <= 0`)).map((r) => r.id);
  } else if (filters.credits === "LOW") {
    creditIds = (
      await prisma.$queryRaw<{ id: string }[]>(
        Prisma.sql`SELECT id FROM "Workspace" WHERE "freeCredits" + "paidCredits" > 0 AND "freeCredits" + "paidCredits" <= ${LOW_CREDIT_THRESHOLD}`,
      )
    ).map((r) => r.id);
  }

  const q = filters.q;
  const where: Prisma.WorkspaceWhereInput = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(creditIds ? { id: { in: creditIds } } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { slug: { contains: q, mode: "insensitive" } },
            // Which business holds a Facebook Page / Instagram account (one page = one business)
            { channels: { some: { externalId: q } } },
            { memberships: { some: { user: { OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] } } } },
          ],
        }
      : {}),
  };

  const [workspaces, total] = await Promise.all([
    prisma.workspace.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (filters.page - 1) * PAGE_SIZE,
      include: {
        memberships: { where: { role: "OWNER" }, take: 1, include: { user: { select: { name: true, email: true, image: true } } } },
        channels: { select: { type: true, isActive: true } },
        _count: { select: { products: true, services: true, creatorPostResources: true, orders: true, bookings: true, conversations: true } },
      },
    }),
    prisma.workspace.count({ where }),
  ]);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={bn ? "সুপার অ্যাডমিন" : "Super Admin"}
        title={bn ? "ওয়ার্কস্পেস ও মার্চেন্ট" : "Workspaces & merchants"}
        description={
          bn
            ? `ফিল্টার অনুযায়ী ${n(total)}টি ওয়ার্কস্পেস পাওয়া গেছে।`
            : `${n(total)} workspace${total === 1 ? "" : "s"} match your filters.`
        }
      />
      <UrlFilters
        lang={lang}
        searchKey="q"
        searchPlaceholder={bn ? "শপ, স্লাগ, মালিকের নাম, ইমেইল বা পেজ ID খুঁজুন…" : "Search shop, slug, owner name, email or page ID…"}
        filters={[
          {
            key: "status",
            label: bn ? "স্ট্যাটাস" : "Statuses",
            options: [
              { value: "ACTIVE", label: bn ? "সক্রিয়" : "Active" },
              { value: "SUSPENDED", label: bn ? "সাসপেন্ডেড" : "Suspended" },
            ],
          },
          {
            key: "credits",
            label: bn ? "ক্রেডিট লেভেল" : "Credit levels",
            options: [
              { value: "LOW", label: bn ? `কম (≤ ${n(LOW_CREDIT_THRESHOLD)})` : `Low (≤ ${n(LOW_CREDIT_THRESHOLD)})` },
              { value: "EMPTY", label: bn ? "খালি (০)" : "Empty (0)" },
            ],
          },
        ]}
      />

      {workspaces.length === 0 ? (
        <EmptyState
          icon={<Building2 />}
          title={bn ? "কোনো ওয়ার্কস্পেস পাওয়া যায়নি" : "No workspaces found"}
          description={bn ? "অন্য কিছু লিখে খুঁজুন বা ফিল্টার মুছে ফেলুন।" : "Try a different search or clear the filters."}
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{bn ? "ওয়ার্কস্পেস" : "Workspace"}</TableHead>
                <TableHead>{bn ? "মালিক" : "Owner"}</TableHead>
                <TableHead>{bn ? "প্রোফাইল ও সেটআপ" : "Profile & Setup"}</TableHead>
                <TableHead>{bn ? "চ্যানেল" : "Channels"}</TableHead>
                <TableHead className="text-right">{bn ? "ক্যাটালগ" : "Catalog"}</TableHead>
                <TableHead className="text-right">{bn ? "ক্রেডিট" : "Credits"}</TableHead>
                <TableHead>{bn ? "স্ট্যাটাস" : "Status"}</TableHead>
                <TableHead className="w-20 text-right">{bn ? "অ্যাকশন" : "Action"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {workspaces.map((w) => {
                const owner = w.memberships[0]?.user;
                const credits = w.freeCredits + w.paidCredits;
                const channelTypes = Array.from(new Set(w.channels.filter((c) => c.isActive).map((c) => c.type)));
                const health = computeWorkspaceHealth({
                  businessType: w.businessType,
                  onboardingCompleted: w.onboardingCompleted,
                  businessDescription: w.businessDescription,
                  logoUrl: w.logoUrl,
                  paymentPolicy: w.paymentPolicy,
                  supportPhone: w.supportPhone,
                  aiEnabled: w.aiEnabled,
                  commentPublicReply: w.commentPublicReply,
                  commentInboxMessage: w.commentInboxMessage,
                  channels: w.channels,
                  counts: {
                    products: w._count.products,
                    services: w._count.services,
                    creatorPostResources: w._count.creatorPostResources,
                  },
                });
                const catalogCount =
                  w.businessType === "CONTENT_CREATOR"
                    ? w._count.creatorPostResources
                    : w.businessType === "SERVICE_BUSINESS"
                      ? w._count.services
                      : w._count.products + w._count.services;
                return (
                  <TableRow key={w.id}>
                    <TableCell>
                      <Link href={`/admin/workspaces/${w.id}`} className="font-medium text-white hover:underline">
                        {w.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {bn ? `যুক্ত হয়েছে ${formatDateTime(w.createdAt)}` : `Since ${formatDateTime(w.createdAt)}`}
                      </p>
                    </TableCell>
                    <TableCell>
                      {owner ? (
                        <div className="flex items-center gap-2.5">
                          <Avatar className="h-7 w-7">
                            {owner.image && <AvatarImage src={owner.image} alt="" referrerPolicy="no-referrer" />}
                            <AvatarFallback className="text-[10px]">{initials(owner.name)}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate text-sm">{owner.name}</p>
                            <p className="truncate text-xs text-muted-foreground">{owner.email}</p>
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">{bn ? "মালিক নেই" : "No owner"}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <Badge variant={health.percent >= 80 ? "success" : health.percent >= 50 ? "warning" : "destructive"}>
                            {n(health.percent)}%
                          </Badge>
                          <span className="text-xs text-slate-300">{getBusinessTypeLabel(w.businessType, bn)}</span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {channelTypes.length ? channelTypes.map((t) => <ChannelBadge key={t} type={t} />) : <span className="text-xs text-muted-foreground">{bn ? "নেই" : "None"}</span>}
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{n(catalogCount)}</TableCell>
                    <TableCell className="text-right">
                      {credits === 0 ? (
                        <Badge variant="destructive">{n(0)}</Badge>
                      ) : credits <= LOW_CREDIT_THRESHOLD ? (
                        <Badge variant="warning">{n(credits)}</Badge>
                      ) : (
                        <span className="font-medium tabular-nums">{n(credits)}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {w.deletedAt ? (
                        <Badge variant="secondary">{bn ? "মুছে ফেলা" : "Deleted"}</Badge>
                      ) : w.deletionRequestedAt ? (
                        <Badge variant="destructive">{bn ? "ডিলিটের অপেক্ষায়" : "Deletion pending"}</Badge>
                      ) : (
                        <WorkspaceStatusBadge status={w.status} lang={lang} />
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button asChild variant="ghost" size="icon" className="h-8 w-8 text-sky-300 hover:bg-sky-500/15 hover:text-sky-200" title={bn ? "বিস্তারিত দেখুন" : "View details"}>
                          <Link href={`/admin/workspaces/${w.id}`}>
                            <Eye className="h-4 w-4" />
                          </Link>
                        </Button>
                        <WorkspaceRowActions workspace={{ id: w.id, name: w.name, status: w.status, freeCredits: w.freeCredits, paidCredits: w.paidCredits }} lang={lang} />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <Pagination lang={lang} page={filters.page} pageSize={PAGE_SIZE} total={total} basePath="/admin/workspaces" params={{ q: filters.q || undefined, status: filters.status, credits: filters.credits }} />
        </Card>
      )}
    </div>
  );
}
