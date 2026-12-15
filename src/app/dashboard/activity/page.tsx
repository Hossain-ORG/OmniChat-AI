import Link from "next/link";
import { History } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { parsePage } from "@/lib/pagination";
import { activityLabel } from "@/lib/activity-labels";
import { formatDateTime } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { EmptyState } from "@/components/shared/empty-state";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Activity log" };

const PAGE_SIZE = 30;

/** Who did what in this business. OWNER only. */
export default async function ActivityPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ workspace }, { lang }, sp] = await Promise.all([requireOwner(), getI18n(), searchParams]);
  const bn = lang === "bn";
  const page = parsePage(sp.page);

  const members = await prisma.membership.findMany({
    where: { workspaceId: workspace.id },
    orderBy: { createdAt: "asc" },
    select: { user: { select: { id: true, name: true } } },
  });
  const memberIds = new Set(members.map((m) => m.user.id));
  const who = sp.who && memberIds.has(sp.who) ? sp.who : undefined;
  const where = { workspaceId: workspace.id, ...(who ? { actorUserId: who } : {}) };

  const [rows, total] = await Promise.all([
    prisma.activityLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
      include: { actor: { select: { name: true } } },
    }),
    prisma.activityLog.count({ where }),
  ]);

  const chip = (href: string, active: boolean, label: string) => (
    <Link
      key={href}
      href={href}
      className={cn(
        "rounded-full border px-3 py-1 text-xs transition-colors",
        active ? "border-primary/50 bg-primary/15 text-white" : "border-white/10 text-slate-400 hover:text-white",
      )}
    >
      {label}
    </Link>
  );

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow={bn ? "টিম" : "Team"}
        title={bn ? "অ্যাক্টিভিটি লগ" : "Activity log"}
        description={
          bn
            ? "টিমের কে কখন কী বদলেছেন: অর্ডার, বুকিং, প্রোডাক্ট, সেটিংস, চ্যানেল আর টিম।"
            : "Who changed what and when: orders, bookings, products, settings, channels and the team."
        }
      />

      <div className="flex flex-wrap gap-2">
        {chip("/dashboard/activity", !who, bn ? "সবাই" : "Everyone")}
        {members.map((m) => chip(`/dashboard/activity?who=${m.user.id}`, who === m.user.id, m.user.name))}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<History />}
          title={bn ? "এখনো কোনো অ্যাক্টিভিটি নেই" : "No activity yet"}
          description={bn ? "টিমের কেউ কিছু বদলালে এখানে দেখা যাবে।" : "Changes made by the team will show up here."}
        />
      ) : (
        <Card className="overflow-hidden">
          {/* Phones: one card per row. */}
          <ul className="divide-y divide-white/[0.06] md:hidden">
            {rows.map((r) => (
              <li key={r.id} className="space-y-1 p-3 text-sm">
                <p className="font-medium text-white">{activityLabel(r.action, lang)}</p>
                {r.summary && <p className="break-words text-xs text-slate-300">{r.summary}</p>}
                <p className="text-[11px] text-muted-foreground">
                  {r.actor?.name ?? (bn ? "মুছে ফেলা অ্যাকাউন্ট" : "Deleted account")} · {formatDateTime(r.createdAt)}
                </p>
              </li>
            ))}
          </ul>
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{bn ? "সময়" : "When"}</TableHead>
                  <TableHead>{bn ? "কে" : "Who"}</TableHead>
                  <TableHead>{bn ? "কী করেছেন" : "What"}</TableHead>
                  <TableHead>{bn ? "বিস্তারিত" : "Details"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(r.createdAt)}</TableCell>
                    <TableCell className="whitespace-nowrap">{r.actor?.name ?? (bn ? "মুছে ফেলা অ্যাকাউন্ট" : "Deleted account")}</TableCell>
                    <TableCell>{activityLabel(r.action, lang)}</TableCell>
                    <TableCell className="max-w-[360px] truncate text-xs text-slate-300" title={r.summary}>
                      {r.summary}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination lang={lang} page={page} pageSize={PAGE_SIZE} total={total} basePath="/dashboard/activity" params={{ who }} />
        </Card>
      )}
    </div>
  );
}
