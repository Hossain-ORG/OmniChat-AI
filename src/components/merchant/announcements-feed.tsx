"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bug,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Megaphone,
  Pin,
  Sparkles,
  Wrench,
  ZoomIn,
} from "lucide-react";
import type { AnnouncementCategory } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { localDigits, type Lang } from "@/lib/i18n";
import { markAnnouncementsReadAction } from "@/server/actions/announcements";
import { cn } from "@/lib/utils";

export interface MerchantAnnouncementItem {
  id: string;
  title: string;
  description: string;
  category: AnnouncementCategory;
  version: string | null;
  attachmentUrl: string | null;
  attachmentName: string | null;
  attachmentType: string | null;
  isPinned: boolean;
  publishedAt: string;
  isUnread: boolean;
}

const CATEGORY_META: Record<
  AnnouncementCategory,
  {
    bn: string;
    en: string;
    badge: "success" | "info" | "warning";
    icon: typeof Sparkles;
    accent: string;
  }
> = {
  FEATURE: {
    bn: "নতুন ফিচার",
    en: "New Feature",
    badge: "success",
    icon: Sparkles,
    accent: "from-emerald-500/20 to-teal-500/5 border-emerald-500/25",
  },
  BUG_FIX: {
    bn: "বাগ ফিক্স",
    en: "Bug Fix",
    badge: "info",
    icon: Bug,
    accent: "from-sky-500/20 to-indigo-500/5 border-sky-500/25",
  },
  MAINTENANCE: {
    bn: "সার্ভার মেইনটেন্যান্স",
    en: "Maintenance",
    badge: "warning",
    icon: Wrench,
    accent: "from-amber-500/20 to-orange-500/5 border-amber-500/25",
  },
  GENERAL: {
    bn: "সাধারণ ঘোষণা",
    en: "General",
    badge: "info",
    icon: Megaphone,
    accent: "from-violet-500/20 to-fuchsia-500/5 border-violet-500/25",
  },
};

const PAGE_SIZE = 10;

export function AnnouncementsFeed({
  items,
  lang = "en",
}: {
  items: MerchantAnnouncementItem[];
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [filter, setFilter] = useState<"ALL" | AnnouncementCategory>("ALL");
  const [page, setPage] = useState(1);
  const [previewImg, setPreviewImg] = useState<{ url: string; title: string } | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const markedRef = useRef(false);

  useEffect(() => {
    if (markedRef.current) return;
    if (!items.some((item) => item.isUnread)) return;
    markedRef.current = true;
    void markAnnouncementsReadAction().then(() => {
      router.refresh();
    });
  }, [items, router]);

  const filtered = filter === "ALL" ? items : items.filter((item) => item.category === filter);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const filterTabs: Array<{ key: "ALL" | AnnouncementCategory; label: string; count: number }> = [
    { key: "ALL", label: bn ? "সব" : "All", count: items.length },
    { key: "FEATURE", label: bn ? "নতুন ফিচার" : "Features", count: items.filter((i) => i.category === "FEATURE").length },
    { key: "BUG_FIX", label: bn ? "বাগ ফিক্স" : "Bug Fixes", count: items.filter((i) => i.category === "BUG_FIX").length },
    { key: "MAINTENANCE", label: bn ? "মেইনটেন্যান্স" : "Maintenance", count: items.filter((i) => i.category === "MAINTENANCE").length },
    { key: "GENERAL", label: bn ? "সাধারণ" : "General", count: items.filter((i) => i.category === "GENERAL").length },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        {filterTabs.map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setFilter(tab.key);
                setPage(1);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition",
                active
                  ? "border-[#5ea2ff]/60 bg-gradient-to-r from-[#1a7bff]/20 to-[#8b5cff]/20 text-white shadow-sm"
                  : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07] hover:text-white",
              )}
            >
              <span>{tab.label}</span>
              <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] tabular-nums leading-none">
                {localDigits(tab.count, lang)}
              </span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-300">
              <Megaphone className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-white">
                {bn ? "কোনো অ্যানাউন্সমেন্ট পাওয়া যায়নি" : "No announcements found"}
              </p>
              <p className="text-xs text-muted-foreground">
                {bn
                  ? "নতুন কোনো ফিচার, বাগ ফিক্স বা সার্ভার আপডেট এলে এখানে দেখতে পাবেন।"
                  : "Platform updates, new features, and maintenance notices will appear here."}
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {paged.map((item) => {
            const meta = CATEGORY_META[item.category];
            const CatIcon = meta.icon;
            return (
              <Card
                key={item.id}
                className={cn(
                  "overflow-hidden transition-colors",
                  item.isPinned && "border-[#7db4ff]/40 bg-gradient-to-br from-[#1a7bff]/[0.08] via-[#8b5cff]/[0.04] to-transparent",
                  item.isUnread && !item.isPinned && "border-emerald-500/35 bg-emerald-500/[0.03]",
                )}
              >
                <CardContent className="p-5 sm:p-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                    <div
                      className={cn(
                        "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border bg-gradient-to-br",
                        meta.accent,
                      )}
                    >
                      <CatIcon className="h-5 w-5 text-white" />
                    </div>

                    <div className="min-w-0 flex-1 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={meta.badge}>{bn ? meta.bn : meta.en}</Badge>
                          {item.version && <Badge variant="outline">{item.version}</Badge>}
                          {item.isPinned && (
                            <Badge variant="outline" className="gap-1 border-amber-400/40 text-amber-300">
                              <Pin className="h-3 w-3" />
                              {bn ? "গুরুত্বপূর্ণ" : "Pinned"}
                            </Badge>
                          )}
                          {item.isUnread && (
                            <Badge variant="success" className="animate-pulse">
                              {bn ? "নতুন" : "NEW"}
                            </Badge>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                          <CalendarClock className="h-3.5 w-3.5" />
                          {new Date(item.publishedAt).toLocaleString(bn ? "bn-BD" : "en-US", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </span>
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-lg font-semibold leading-snug text-white">{item.title}</h3>
                        {(() => {
                          const isLong = item.description.length > 180 || item.description.split("\n").length > 3;
                          const expanded = Boolean(expandedIds[item.id]);
                          return (
                            <div className="space-y-1.5">
                              <p
                                className={cn(
                                  "whitespace-pre-line text-sm leading-relaxed text-slate-300",
                                  isLong && !expanded && "line-clamp-3",
                                )}
                              >
                                {item.description}
                              </p>
                              {isLong && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                                  }
                                  className="text-xs font-medium text-sky-400 transition hover:text-sky-300"
                                >
                                  {expanded
                                    ? bn
                                      ? "সংক্ষেপে দেখুন"
                                      : "See less"
                                    : bn
                                      ? "আরও দেখুন"
                                      : "See more"}
                                </button>
                              )}
                            </div>
                          );
                        })()}
                      </div>

                      {item.attachmentUrl && (
                        <div className="pt-1">
                          {item.attachmentType === "image" ? (
                            <button
                              type="button"
                              onClick={() => setPreviewImg({ url: item.attachmentUrl!, title: item.title })}
                              className="group relative inline-flex cursor-zoom-in overflow-hidden rounded-2xl border border-white/10 bg-black/30"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={item.attachmentUrl}
                                alt={item.attachmentName ?? item.title}
                                className="max-h-64 w-auto max-w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                              />
                              <span className="absolute bottom-2.5 right-2.5 flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
                                <ZoomIn className="h-3.5 w-3.5" />
                                {bn ? "বড় করে দেখুন" : "View full"}
                              </span>
                            </button>
                          ) : (
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                              <div className="flex min-w-0 items-center gap-3">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-300">
                                  <FileText className="h-4 w-4" />
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-medium text-white">
                                    {item.attachmentName || (bn ? "সংযুক্ত ডকুমেন্ট" : "Attached document")}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {bn ? "ডকুমেন্ট ফাইল" : "Document attachment"}
                                  </p>
                                </div>
                              </div>
                              <Button asChild size="sm" variant="outline" className="gap-1.5">
                                <a href={item.attachmentUrl} target="_blank" rel="noreferrer">
                                  <Download className="h-3.5 w-3.5" />
                                  {bn ? "দেখুন / ডাউনলোড" : "Open / Download"}
                                </a>
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span>
                {bn
                  ? `পৃষ্ঠা ${localDigits(safePage, lang)} / ${localDigits(totalPages, lang)}`
                  : `Page ${safePage} of ${totalPages}`}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      <Dialog open={Boolean(previewImg)} onOpenChange={(open) => !open && setPreviewImg(null)}>
        <DialogContent className="max-w-3xl overflow-hidden p-4">
          <DialogHeader className="pr-10">
            <DialogTitle className="truncate text-sm">{previewImg?.title}</DialogTitle>
          </DialogHeader>
          {previewImg && (
            <div className="flex items-center justify-center rounded-xl border border-white/10 bg-black/40 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previewImg.url} alt={previewImg.title} className="max-h-[78vh] w-auto rounded-lg object-contain" />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
