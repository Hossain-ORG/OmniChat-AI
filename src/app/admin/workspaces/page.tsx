import Link from "next/link";
import { Building2 } from "lucide-react";
import { Prisma } from "@prisma/client";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDateTime, formatNumber, initials } from "@/lib/utils";
import { adminWorkspaceFilterSchema } from "@/lib/validations/admin";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { ChannelBadge, WorkspaceStatusBadge } from "@/components/shared/status-badges";
import { WorkspaceRowActions } from "@/components/admin/workspace-actions";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Workspaces" };
const PAGE_SIZE = 20;
const LOW_CREDIT_THRESHOLD = 50;

export default async function AdminWorkspacesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireSuperAdmin();
  const filters = adminWorkspaceFilterSchema.parse(await searchParams);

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
        _count: { select: { products: true, orders: true, conversations: true } },
      },
    }),
    prisma.workspace.count({ where }),
  ]);

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Super Admin" title="Workspaces & merchants" description={`${formatNumber(total)} workspace${total === 1 ? "" : "s"} match your filters.`} />
      <UrlFilters
        searchKey="q"
        searchPlaceholder="Search shop, slug, owner name or email…"
        filters={[
          { key: "status", label: "Statuses", options: [{ value: "ACTIVE", label: "Active" }, { value: "SUSPENDED", label: "Suspended" }] },
          { key: "credits", label: "Credit levels", options: [{ value: "LOW", label: `Low (≤ ${LOW_CREDIT_THRESHOLD})` }, { value: "EMPTY", label: "Empty (0)" }] },
        ]}
      />

      {workspaces.length === 0 ? (
        <EmptyState icon={<Building2 />} title="No workspaces found" description="Try a different search or clear the filters." />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Workspace</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>Channels</TableHead>
                <TableHead className="text-right">Products</TableHead>
                <TableHead className="text-right">Orders</TableHead>
                <TableHead className="text-right">Credits</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {workspaces.map((w) => {
                const owner = w.memberships[0]?.user;
                const credits = w.freeCredits + w.paidCredits;
                const channelTypes = Array.from(new Set(w.channels.filter((c) => c.isActive).map((c) => c.type)));
                return (
                  <TableRow key={w.id}>
                    <TableCell>
                      <Link href={`/admin/workspaces/${w.id}`} className="font-medium text-white hover:underline">
                        {w.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">Since {formatDateTime(w.createdAt)}</p>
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
                        <span className="text-xs text-muted-foreground">No owner</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {channelTypes.length ? channelTypes.map((t) => <ChannelBadge key={t} type={t} />) : <span className="text-xs text-muted-foreground">None</span>}
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(w._count.products)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(w._count.orders)}</TableCell>
                    <TableCell className="text-right">
                      {credits === 0 ? (
                        <Badge variant="destructive">0</Badge>
                      ) : credits <= LOW_CREDIT_THRESHOLD ? (
                        <Badge variant="warning">{formatNumber(credits)}</Badge>
                      ) : (
                        <span className="font-medium tabular-nums">{formatNumber(credits)}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <WorkspaceStatusBadge status={w.status} />
                    </TableCell>
                    <TableCell>
                      <WorkspaceRowActions workspace={{ id: w.id, name: w.name, status: w.status, freeCredits: w.freeCredits, paidCredits: w.paidCredits }} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <Pagination page={filters.page} pageSize={PAGE_SIZE} total={total} basePath="/admin/workspaces" params={{ q: filters.q || undefined, status: filters.status, credits: filters.credits }} />
        </Card>
      )}
    </div>
  );
}
