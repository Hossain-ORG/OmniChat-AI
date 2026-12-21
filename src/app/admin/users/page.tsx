import Link from "next/link";
import { UserSearch } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireSuperAdmin } from "@/lib/auth";
import { getLang, pageTitle } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { formatDateTime, formatNumber, initials } from "@/lib/utils";
import { ACCOUNT_PURGE_DAYS, daysSince, deletionPhase, MAX_WORKSPACES_PER_USER, purgeAt, selfRestoreUntil } from "@/lib/account-lifecycle";
import { purgeExpiredAccounts } from "@/lib/account-deletion";
import { adminUserFilterSchema } from "@/lib/validations/admin";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { UserRowActions } from "@/components/admin/user-row-actions";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TABLE_PAGE_SIZE as PAGE_SIZE } from "@/lib/pagination";

export const generateMetadata = pageTitle("Users", "ইউজার");
export const dynamic = "force-dynamic";

const DAY_MS = 86_400_000;

/** Super admin: every account, how long since each was last seen, and deleted accounts to restore or purge. */
export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireSuperAdmin();
  const [filters, lang] = await Promise.all([adminUserFilterSchema.parse(await searchParams), getLang()]);
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);

  // Accounts past day 30 are purged here too, so nothing waits on the scheduled job alone.
  await purgeExpiredAccounts(20);

  const q = filters.q;
  const and: Prisma.UserWhereInput[] = [];
  if (filters.status) and.push({ status: filters.status });
  if (q) and.push({ OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] });
  if (filters.inactive) {
    const cutoff = new Date(Date.now() - Number(filters.inactive) * DAY_MS);
    and.push({ OR: [{ lastActiveAt: null }, { lastActiveAt: { lt: cutoff } }] });
    and.push({ OR: [{ lastLoginAt: null }, { lastLoginAt: { lt: cutoff } }] });
  }
  if (filters.role === "OWNER") and.push({ memberships: { some: { role: "OWNER" } } });
  if (filters.role === "MODERATOR") and.push({ memberships: { some: { role: { not: "OWNER" } } } });
  if (filters.role === "NONE") and.push({ memberships: { none: {} } });
  const where: Prisma.UserWhereInput = and.length ? { AND: and } : {};

  const orderBy: Prisma.UserOrderByWithRelationInput[] =
    filters.sort === "inactive"
      ? [{ lastActiveAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }]
      : [{ createdAt: "desc" }];

  const [users, total, pendingCount] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy,
      take: PAGE_SIZE,
      skip: (filters.page - 1) * PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        platformRole: true,
        status: true,
        deletionRequestedAt: true,
        deletedAt: true,
        lastLoginAt: true,
        lastActiveAt: true,
        maxWorkspaces: true,
        createdAt: true,
        memberships: {
          orderBy: { createdAt: "asc" },
          select: { role: true, workspace: { select: { id: true, name: true, deletionRequestedAt: true, deletedAt: true } } },
        },
      },
    }),
    prisma.user.count({ where }),
    prisma.user.count({ where: { status: "DELETION_PENDING" } }),
  ]);

  const seenText = (d: Date | null) => (d ? formatDateTime(d) : bn ? "কখনো না" : "Never");

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={bn ? "সুপার অ্যাডমিন" : "Super Admin"}
        title={bn ? "ইউজার ও অ্যাক্টিভিটি" : "Users & activity"}
        description={
          bn
            ? `ফিল্টার অনুযায়ী ${n(total)} জন ইউজার। ডিলিটের অপেক্ষায় ${n(pendingCount)}টি অ্যাকাউন্ট।`
            : `${n(total)} user${total === 1 ? "" : "s"} match. ${n(pendingCount)} account(s) waiting for deletion.`
        }
      />
      <UrlFilters
        lang={lang}
        searchKey="q"
        searchPlaceholder={bn ? "নাম বা ইমেইল খুঁজুন…" : "Search name or email…"}
        filters={[
          {
            key: "inactive",
            label: bn ? "নিষ্ক্রিয়" : "Inactive",
            options: [
              { value: "7", label: bn ? "৭+ দিন" : "7+ days" },
              { value: "30", label: bn ? "৩০+ দিন" : "30+ days" },
              { value: "90", label: bn ? "৯০+ দিন" : "90+ days" },
            ],
          },
          {
            key: "role",
            label: bn ? "ভূমিকা" : "Role",
            options: [
              { value: "OWNER", label: bn ? "মালিক" : "Owner" },
              { value: "MODERATOR", label: bn ? "মডারেটর" : "Moderator" },
              { value: "NONE", label: bn ? "কোনো ব্যবসায় নেই" : "In no business" },
            ],
          },
          {
            key: "status",
            label: bn ? "স্ট্যাটাস" : "Status",
            options: [
              { value: "ACTIVE", label: bn ? "সক্রিয়" : "Active" },
              { value: "DELETION_PENDING", label: bn ? "ডিলিটের অপেক্ষায়" : "Deletion pending" },
              { value: "DELETED", label: bn ? "মুছে ফেলা" : "Deleted" },
            ],
          },
          {
            key: "sort",
            label: bn ? "সাজান" : "Sort",
            options: [
              { value: "inactive", label: bn ? "সবচেয়ে বেশি দিন নিষ্ক্রিয় আগে" : "Longest inactive first" },
              { value: "newest", label: bn ? "নতুন আগে" : "Newest first" },
            ],
          },
        ]}
      />

      {users.length === 0 ? (
        <EmptyState
          icon={<UserSearch />}
          title={bn ? "কোনো ইউজার পাওয়া যায়নি" : "No users found"}
          description={bn ? "অন্য কিছু লিখে খুঁজুন বা ফিল্টার মুছে ফেলুন।" : "Try a different search or clear the filters."}
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{bn ? "ইউজার" : "User"}</TableHead>
                <TableHead>{bn ? "ব্যবসা" : "Business"}</TableHead>
                <TableHead>{bn ? "শেষ লগইন" : "Last login"}</TableHead>
                <TableHead>{bn ? "শেষ ব্যবহার" : "Last active"}</TableHead>
                <TableHead>{bn ? "নিষ্ক্রিয়" : "Inactive"}</TableHead>
                <TableHead>{bn ? "স্ট্যাটাস" : "Status"}</TableHead>
                <TableHead className="w-14 text-right">{bn ? "অ্যাকশন" : "Action"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => {
                const lastSeen = [u.lastActiveAt, u.lastLoginAt].filter((d): d is Date => Boolean(d)).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
                const idle = daysSince(lastSeen);
                return (
                  <TableRow key={u.id}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <Avatar className="h-7 w-7">
                          {u.image && <AvatarImage src={u.image} alt="" referrerPolicy="no-referrer" />}
                          <AvatarFallback className="text-[10px]">{initials(u.name)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="truncate text-sm">
                            {u.name}
                            {u.platformRole === "SUPER_ADMIN" && <Badge variant="secondary" className="ml-1.5">Admin</Badge>}
                          </div>
                          <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {bn ? `যুক্ত ${formatDateTime(u.createdAt)}` : `Joined ${formatDateTime(u.createdAt)}`}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {u.memberships.length === 0 ? (
                        <span className="text-xs text-muted-foreground">{bn ? "কোনো ব্যবসায় নেই" : "None"}</span>
                      ) : (
                        <div className="space-y-1">
                          {u.memberships.map((m) => (
                            <div key={m.workspace.id} className="flex flex-wrap items-center gap-1.5 text-sm">
                              <Link href={`/admin/workspaces/${m.workspace.id}`} className="hover:underline">
                                {m.workspace.name}
                              </Link>
                              <Badge variant={m.role === "OWNER" ? "default" : "secondary"}>
                                {m.role === "OWNER" ? (bn ? "মালিক" : "Owner") : bn ? "মডারেটর" : "Moderator"}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      )}
                      {u.maxWorkspaces != null && u.maxWorkspaces !== MAX_WORKSPACES_PER_USER && (
                        <p className="mt-1 text-[11px] text-sky-300">
                          {bn ? `সীমা: ${n(u.maxWorkspaces)}টি` : `Limit: ${u.maxWorkspaces}`}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">{seenText(u.lastLoginAt)}</TableCell>
                    <TableCell className="text-xs">{seenText(u.lastActiveAt)}</TableCell>
                    <TableCell>
                      {u.status !== "ACTIVE" ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : idle === null ? (
                        <Badge variant="secondary">{bn ? "কখনো আসেননি" : "Never seen"}</Badge>
                      ) : idle === 0 ? (
                        <Badge variant="success">{bn ? "আজ" : "Today"}</Badge>
                      ) : (
                        <Badge variant={idle >= 30 ? "destructive" : idle >= 7 ? "warning" : "secondary"}>
                          {bn ? `${n(idle)} দিন` : `${idle} day${idle === 1 ? "" : "s"}`}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {u.status === "ACTIVE" ? (
                        <Badge variant="success">{bn ? "সক্রিয়" : "Active"}</Badge>
                      ) : u.status === "DELETED" ? (
                        <div>
                          <Badge variant="secondary">{bn ? "মুছে ফেলা" : "Deleted"}</Badge>
                          {u.deletedAt && <p className="mt-1 text-[11px] text-muted-foreground">{formatDateTime(u.deletedAt)}</p>}
                        </div>
                      ) : u.deletionRequestedAt ? (
                        <div>
                          <Badge variant="destructive">
                            {bn
                              ? `ডিলিট: দিন ${n(Math.min(ACCOUNT_PURGE_DAYS, (daysSince(u.deletionRequestedAt) ?? 0) + 1))}/${n(ACCOUNT_PURGE_DAYS)}`
                              : `Deleting: day ${Math.min(ACCOUNT_PURGE_DAYS, (daysSince(u.deletionRequestedAt) ?? 0) + 1)}/${ACCOUNT_PURGE_DAYS}`}
                          </Badge>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            {deletionPhase(u.deletionRequestedAt) === "self_restore"
                              ? bn
                                ? `নিজে ফেরাতে পারবেন ${formatDateTime(selfRestoreUntil(u.deletionRequestedAt))} পর্যন্ত`
                                : `Self-restore until ${formatDateTime(selfRestoreUntil(u.deletionRequestedAt))}`
                              : bn
                                ? `শুধু সাপোর্ট ফেরাতে পারবে, মুছবে ${formatDateTime(purgeAt(u.deletionRequestedAt))}`
                                : `Support only; purged ${formatDateTime(purgeAt(u.deletionRequestedAt))}`}
                          </p>
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right">
                      <UserRowActions lang={lang} user={{ id: u.id, email: u.email, status: u.status, maxWorkspaces: u.maxWorkspaces }} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <Pagination
            lang={lang}
            page={filters.page}
            pageSize={PAGE_SIZE}
            total={total}
            basePath="/admin/users"
            params={{ q: filters.q || undefined, status: filters.status, inactive: filters.inactive, role: filters.role, sort: filters.sort }}
          />
        </Card>
      )}
    </div>
  );
}
