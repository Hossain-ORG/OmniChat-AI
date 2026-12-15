import Link from "next/link";
import { notFound } from "next/navigation";
import { Activity, MessageSquareReply, MessagesSquare, Pencil, ReceiptText } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { MODULES, MODULE_LABELS, accessLevel, isOwnerRole } from "@/lib/permissions";
import { activityLabel } from "@/lib/activity-labels";
import { formatDateTime, timeAgo } from "@/lib/utils";
import { idSchema } from "@/lib/validations/common";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";
export const metadata = { title: "Team member" };

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

/** Owner: one team member in detail — access, 30-day numbers and recent activity. */
export default async function TeamMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ workspace }, { lang }, { id }] = await Promise.all([requireOwner(), getI18n(), params]);
  const bn = lang === "bn";
  const n = (v: number) => localDigits(v, lang);
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) notFound();

  const m = await prisma.membership.findFirst({
    where: { id: parsed.data, workspaceId: workspace.id },
    select: {
      id: true,
      role: true,
      permissions: true,
      createdAt: true,
      lastActiveAt: true,
      userId: true,
      user: { select: { name: true, email: true, image: true, lastLoginAt: true, emailVerified: true } },
      invitedById: true,
    },
  });
  if (!m) notFound();

  const since = new Date(Date.now() - 30 * 86_400_000);
  const scope = { workspaceId: workspace.id, actorUserId: m.userId };
  const [replies, orderChanges, bookingChanges, activityCount, openChats, recent, inviter] = await Promise.all([
    prisma.message.count({ where: { ...scope, role: "AGENT", createdAt: { gte: since } } }),
    prisma.activityLog.count({ where: { ...scope, createdAt: { gte: since }, action: { startsWith: "order." } } }),
    prisma.activityLog.count({ where: { ...scope, createdAt: { gte: since }, action: { startsWith: "booking." } } }),
    prisma.activityLog.count({ where: { ...scope, createdAt: { gte: since } } }),
    prisma.conversation.count({ where: { workspaceId: workspace.id, assignedToId: m.userId } }),
    prisma.activityLog.findMany({
      where: scope,
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, action: true, summary: true, createdAt: true },
    }),
    m.invitedById ? prisma.user.findUnique({ where: { id: m.invitedById }, select: { name: true } }) : null,
  ]);

  const owner = isOwnerRole(m.role);
  const access = { role: m.role, permissions: m.permissions };
  const levelBadge = (level: "none" | "view" | "full") =>
    level === "full" ? (
      <Badge variant="success">{bn ? "পূর্ণ" : "Full"}</Badge>
    ) : level === "view" ? (
      <Badge variant="info">{bn ? "শুধু দেখা" : "View"}</Badge>
    ) : (
      <Badge variant="muted">{bn ? "বন্ধ" : "Off"}</Badge>
    );

  const online = Boolean(m.lastActiveAt && Date.now() - m.lastActiveAt.getTime() < 10 * 60_000);
  const status = !m.user.emailVerified ? (
    <Badge variant="warning">{bn ? "লগইন বাকি" : "Not logged in yet"}</Badge>
  ) : !m.user.lastLoginAt && !m.lastActiveAt ? (
    <Badge variant="warning">{bn ? "এখনো লগইন করেননি" : "Never logged in"}</Badge>
  ) : online ? (
    <Badge variant="success">{bn ? "অনলাইন" : "Online"}</Badge>
  ) : (
    <span className="flex flex-wrap items-center gap-1.5">
      <Badge variant="muted">{bn ? "অফলাইন" : "Offline"}</Badge>
      {m.lastActiveAt && <span className="text-xs font-normal text-muted-foreground">{timeAgo(m.lastActiveAt)}</span>}
    </span>
  );

  const info: { label: string; value: React.ReactNode }[] = [
    { label: bn ? "যোগ দিয়েছেন" : "Joined", value: formatDateTime(m.createdAt) },
    { label: bn ? "অবস্থা" : "Status", value: status },
    {
      label: bn ? "শেষ লগইন" : "Last login",
      value: m.user.lastLoginAt
        ? formatDateTime(m.user.lastLoginAt)
        : "—",
    },
    { label: bn ? "ইনভাইট করেছেন" : "Invited by", value: inviter?.name ?? "—" },
  ];

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        backHref="/dashboard/team"
        backLabel={bn ? "টিম" : "Team"}
        eyebrow={bn ? "টিম মেম্বার" : "Team member"}
        title={m.user.name}
        actions={
          owner ? undefined : (
            <Button asChild>
              <Link href={`/dashboard/team/${m.id}/edit`}>
                <Pencil /> {bn ? "অনুমতি এডিট" : "Edit access"}
              </Link>
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="flex flex-col gap-5 p-4 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar className="h-14 w-14 shrink-0">
              {m.user.image && <AvatarImage src={m.user.image} alt="" />}
              <AvatarFallback>{initials(m.user.name)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-lg font-semibold text-white">{m.user.name}</p>
                <Badge variant={owner ? "brand" : "info"}>{owner ? (bn ? "মালিক" : "Owner") : bn ? "মডারেটর" : "Moderator"}</Badge>
              </div>
              <p className="truncate text-sm text-muted-foreground">{m.user.email}</p>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm sm:grid-cols-4">
            {info.map((i) => (
              <div key={i.label} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{i.label}</dt>
                <dd className="truncate font-medium text-white">{i.value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <StatGrid cols={4}>
        <StatCard label={bn ? "রিপ্লাই" : "Replies"} value={n(replies)} hint={bn ? "গত ৩০ দিন" : "Last 30 days"} icon={<MessageSquareReply />} tone="brand" />
        <StatCard
          label={bn ? "অর্ডার/বুকিং আপডেট" : "Order/booking updates"}
          value={n(orderChanges + bookingChanges)}
          hint={bn ? "গত ৩০ দিন" : "Last 30 days"}
          icon={<ReceiptText />}
          tone="violet"
        />
        <StatCard label={bn ? "হাতে থাকা চ্যাট" : "Assigned chats"} value={n(openChats)} hint={bn ? "এখন" : "Right now"} icon={<MessagesSquare />} tone="amber" />
        <StatCard label={bn ? "মোট অ্যাক্টিভিটি" : "All activity"} value={n(activityCount)} hint={bn ? "গত ৩০ দিন" : "Last 30 days"} icon={<Activity />} tone="emerald" />
      </StatGrid>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card>
          <CardHeader>
            <CardTitle>{bn ? "অনুমতি" : "Access"}</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <ul className="divide-y divide-white/[0.06]">
              {MODULES.map((key) => (
                <li key={key} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span>{MODULE_LABELS[key][bn ? "bn" : "en"]}</span>
                  {levelBadge(accessLevel(access, key))}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
            <CardTitle>{bn ? "সাম্প্রতিক কাজ" : "Recent activity"}</CardTitle>
            <Button asChild size="sm" variant="outline">
              <Link href={`/dashboard/activity?who=${m.userId}`}>{bn ? "সব দেখুন" : "See all"}</Link>
            </Button>
          </CardHeader>
          <CardContent className="pt-0">
            {recent.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{bn ? "এখনো কোনো কাজ করেননি।" : "No activity yet."}</p>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {recent.map((r) => (
                  <li key={r.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-white">{activityLabel(r.action, lang)}</p>
                      {r.summary && <p className="truncate text-xs text-muted-foreground">{r.summary}</p>}
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground" title={formatDateTime(r.createdAt)}>
                      {timeAgo(r.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
