import Link from "next/link";
import { ArrowLeft, Bot, Headset, MessageCircle } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireSuperAdmin } from "@/lib/auth";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { getLang, pageTitle } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { cn, formatDateTime, formatNumber, initials, timeAgo, truncate } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { AutoRefresh } from "@/components/shared/auto-refresh";
import { UrlFilters } from "@/components/shared/url-filters";
import { AdminSupportAiToggle, AdminSupportReplyBox, AdminSupportThread } from "@/components/admin/admin-support-controls";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Support chats", "সাপোর্ট চ্যাট");

export default async function AdminSupportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireSuperAdmin();
  const [sp, lang] = await Promise.all([searchParams, getLang()]);
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);

  const selectedId = sp.t?.trim() || undefined;
  const stateFilter = sp.state === "ADMIN" || sp.state === "AI" ? sp.state : undefined;
  const q = sp.q?.trim() || "";

  const where: Prisma.SupportThreadWhereInput = {
    ...(stateFilter === "ADMIN" ? { needsAdmin: true } : stateFilter === "AI" ? { needsAdmin: false } : {}),
    ...(q
      ? {
          OR: [
            { workspace: { name: { contains: q, mode: "insensitive" } } },
            { user: { name: { contains: q, mode: "insensitive" } } },
            { user: { email: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [threads, totalCount, adminCount, aiCount] = await Promise.all([
    prisma.supportThread.findMany({
      where,
      orderBy: [{ unreadByAdmin: "desc" }, { lastMessageAt: "desc" }],
      take: 100,
      include: {
        workspace: { select: { id: true, name: true, logoUrl: true } },
        user: { select: { name: true, email: true } },
        messages: {
          where: { role: { not: "SYSTEM" } },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    }),
    prisma.supportThread.count(),
    prisma.supportThread.count({ where: { needsAdmin: true } }),
    prisma.supportThread.count({ where: { needsAdmin: false } }),
  ]);

  const activeThreadId = selectedId ?? threads[0]?.id;
  const selected = activeThreadId
    ? await prisma.supportThread.findUnique({
        where: { id: activeThreadId },
        include: {
          workspace: { select: { id: true, name: true, logoUrl: true } },
          user: { select: { name: true, email: true } },
          messages: { orderBy: { createdAt: "asc" }, take: 150 },
        },
      })
    : null;

  if (selected && selected.unreadByAdmin > 0) {
    await prisma.supportThread.update({
      where: { id: selected.id },
      data: { unreadByAdmin: 0 },
    });
  }

  const hasExplicitThread = Boolean(selectedId && selected);
  const tabHref = (nextState?: string) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (nextState) params.set("state", nextState);
    const qs = params.toString();
    return qs ? `/admin/support?${qs}` : "/admin/support";
  };

  const threadHref = (id: string) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (stateFilter) params.set("state", stateFilter);
    params.set("t", id);
    return `/admin/support?${params.toString()}`;
  };

  const tabs = [
    { key: undefined, label: bn ? "সব চ্যাট" : "All", count: totalCount },
    { key: "ADMIN", label: bn ? "অ্যাডমিন প্রয়োজন" : "Needs Admin", count: adminCount },
    { key: "AI", label: "AI", count: aiCount },
  ] as const;

  return (
    <div className="animate-fade-up space-y-5">
      {!env.pusherEnabled && <AutoRefresh intervalMs={6000} />}
      <PageHeader
        eyebrow={bn ? "সুপার অ্যাডমিন" : "Super Admin"}
        title={bn ? "সাপোর্ট চ্যাট" : "Support chats"}
        description={
          bn
            ? "মার্চেন্টদের প্রশ্ন ও হ্যান্ডওভার করা চ্যাট এখানে দেখুন এবং সরাসরি উত্তর দিন।"
            : "View merchant support conversations and respond to chats handed over by AI."
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-1.5">
          {tabs.map((tab) => {
            const active = stateFilter === tab.key;
            return (
              <Link
                key={tab.label}
                href={tabHref(tab.key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-all",
                  active
                    ? "bg-gradient-to-r from-[#0a7cff] to-[#0b35c8] text-white shadow-sm"
                    : "text-slate-400 hover:bg-white/[0.05] hover:text-white",
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none",
                    active ? "bg-white/20 text-white" : "bg-white/[0.06] text-slate-300",
                  )}
                >
                  {n(tab.count)}
                </span>
              </Link>
            );
          })}
        </div>

        <div className="w-full lg:w-72">
          <UrlFilters
            lang={lang}
            searchKey="q"
            searchPlaceholder={bn ? "শপ বা মার্চেন্টের নাম খুঁজুন…" : "Search workspace or user…"}
          />
        </div>
      </div>

      {threads.length === 0 ? (
        <EmptyState
          icon={<MessageCircle />}
          title={bn ? "এখনো কোনো সাপোর্ট মেসেজ আসেনি" : "No support conversations yet"}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <Card
            className={cn(
              "scrollbar-thin flex h-[calc(100vh-240px)] min-h-[460px] flex-col overflow-y-auto lg:col-span-4",
              hasExplicitThread ? "hidden lg:flex" : "flex",
            )}
          >
            <ul className="divide-y divide-white/[0.06]">
              {threads.map((t) => {
                const isSelected = selected?.id === t.id;
                const last = t.messages[0];
                return (
                  <li key={t.id}>
                    <Link
                      href={threadHref(t.id)}
                      className={cn(
                        "flex gap-3 border-l-2 border-l-transparent px-4 py-3.5 transition-colors hover:bg-white/[0.03]",
                        isSelected && "border-l-[#7db4ff] bg-brand-500/10 hover:bg-brand-500/15",
                      )}
                    >
                      <Avatar className="h-9 w-9 shrink-0 border border-white/10">
                        {t.workspace.logoUrl && <AvatarImage src={t.workspace.logoUrl} alt={t.workspace.name} />}
                        <AvatarFallback className="bg-brand-500/20 text-xs font-semibold text-brand-200">
                          {initials(t.workspace.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className={cn("truncate text-sm", t.unreadByAdmin > 0 ? "font-semibold text-white" : "font-medium text-slate-100")}>
                              {t.workspace.name}
                            </p>
                            <p className="truncate text-[11px] text-slate-400">{t.user.name}</p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span className="text-[11px] text-muted-foreground">{timeAgo(t.lastMessageAt)}</span>
                            <div className="flex items-center gap-1">
                              {t.needsAdmin ? (
                                <Badge variant="warning" className="text-[10px]">
                                  <Headset className="h-3 w-3" /> {bn ? "অ্যাডমিন" : "Admin"}
                                </Badge>
                              ) : (
                                <Badge variant="info" className="text-[10px]">
                                  <Bot className="h-3 w-3" /> AI
                                </Badge>
                              )}
                              {t.unreadByAdmin > 0 && !isSelected && (
                                <Badge variant="destructive" className="text-[10px]">
                                  {n(t.unreadByAdmin)} {bn ? "নতুন" : "new"}
                                </Badge>
                              )}
                            </div>
                          </div>
                        </div>
                        {last && (
                          <p className="mt-1.5 truncate text-xs text-slate-300">
                            {last.role === "ADMIN" ? (bn ? "আপনি: " : "You: ") : last.role === "AI" ? "🤖 " : ""}
                            {truncate(last.content, 65)}
                          </p>
                        )}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>

          {selected ? (
            <Card
              className={cn(
                "flex h-[calc(100vh-240px)] min-h-[460px] flex-col overflow-hidden lg:col-span-8",
                hasExplicitThread ? "flex" : "hidden lg:flex",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3">
                <div className="flex items-center gap-3">
                  <Link
                    href={tabHref(stateFilter)}
                    className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:bg-white/5 lg:hidden"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </Link>
                  <Avatar className="h-9 w-9 shrink-0 border border-white/10">
                    {selected.workspace.logoUrl && <AvatarImage src={selected.workspace.logoUrl} alt={selected.workspace.name} />}
                    <AvatarFallback className="bg-brand-500/20 text-xs font-semibold text-brand-200">
                      {initials(selected.workspace.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <Link href={`/admin/workspaces/${selected.workspace.id}`} className="font-semibold text-white hover:underline">
                      {selected.workspace.name}
                    </Link>
                    <p className="text-xs text-slate-400">
                      {selected.user.name} · {selected.user.email}
                    </p>
                  </div>
                </div>
                <AdminSupportAiToggle threadId={selected.id} needsAdmin={selected.needsAdmin} lang={lang} />
              </div>

              {selected.needsAdmin && selected.handoverReason && (
                <div className="border-b border-amber-500/20 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
                  <strong>{bn ? "হ্যান্ডওভার কারণ:" : "Handover reason:"}</strong> {selected.handoverReason}
                </div>
              )}

              <AdminSupportThread
                threadId={selected.id}
                userName={selected.user.name}
                lang={lang}
                messages={selected.messages.map((m) => ({
                  id: m.id,
                  role: m.role,
                  content: m.content,
                  createdAtText: formatDateTime(m.createdAt),
                }))}
              />

              <AdminSupportReplyBox threadId={selected.id} lang={lang} />
            </Card>
          ) : (
            <div className="hidden lg:col-span-8 lg:block">
              <EmptyState title={bn ? "একটি চ্যাট সিলেক্ট করুন" : "Select a support thread"} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
