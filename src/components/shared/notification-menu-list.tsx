"use client";

import Link from "next/link";
import { CheckCheck, Loader2 } from "lucide-react";
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { localDigits, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { notificationMeta } from "@/components/shared/notification-meta";

/** One row of the bell, as /api/notifications/human and /api/admin/notifications return it. */
export interface BellItem {
  id: string;
  type: string;
  title: string;
  body: string | null;
  href: string | null;
  unread: boolean;
  createdAt: string;
}

/** "5 min ago" / "৫ মিনিট আগে". */
export function notificationAgo(iso: string, lang: Lang): string {
  const bn = lang === "bn";
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return bn ? "এইমাত্র" : "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return bn ? `${localDigits(m, lang)} মিনিট আগে` : `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return bn ? `${localDigits(h, lang)} ঘণ্টা আগে` : `${h}h ago`;
  const d = Math.floor(h / 24);
  return bn ? `${localDigits(d, lang)} দিন আগে` : `${d}d ago`;
}

/**
 * The bell's dropdown body, shared by the super admin and business panels: header with "mark all
 * read", the list (scrolls and loads more), and a link to the full Notifications page.
 */
export function NotificationMenuList({
  lang,
  items,
  unreadCount,
  loading,
  loadingMore,
  hasMore,
  onLoadMore,
  onOpen,
  onMarkAll,
  allHref,
  extraTop,
}: {
  lang: Lang;
  items: BellItem[];
  unreadCount: number;
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
  /** Marks the item read; navigation happens through the link when it has a page. */
  onOpen: (item: BellItem) => void;
  onMarkAll: () => void;
  /** The full Notifications page. */
  allHref: string;
  /** Rows under the header (e.g. "enable push"). */
  extraTop?: React.ReactNode;
}) {
  const bn = lang === "bn";
  return (
    <>
      <DropdownMenuLabel className="flex items-center justify-between gap-2 px-2 py-1.5">
        <div className="flex items-center gap-2 text-sm">
          <span>{bn ? "নোটিফিকেশন" : "Notifications"}</span>
          {unreadCount > 0 && (
            <Badge variant="default" className="text-[10px]">
              {localDigits(unreadCount, lang)} {bn ? "নতুন" : "new"}
            </Badge>
          )}
        </div>
        <button
          type="button"
          disabled={unreadCount === 0}
          onClick={onMarkAll}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-primary transition hover:bg-white/[0.06] disabled:pointer-events-none disabled:opacity-40"
        >
          <CheckCheck className="h-3.5 w-3.5" />
          {bn ? "সব পঠিত" : "Mark all read"}
        </button>
      </DropdownMenuLabel>
      {extraTop}
      <DropdownMenuSeparator />
      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center px-3 py-6 text-xs text-muted-foreground">
          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
          {bn ? "লোড হচ্ছে..." : "Loading..."}
        </div>
      ) : items.length === 0 ? (
        <div className="px-3 py-6 text-center text-xs text-muted-foreground">{bn ? "কোনো নোটিফিকেশন নেই" : "No notifications yet"}</div>
      ) : (
        <div
          className="max-h-80 overflow-y-auto"
          onScroll={(e) => {
            const el = e.currentTarget;
            if (hasMore && !loadingMore && el.scrollTop + el.clientHeight >= el.scrollHeight - 24) onLoadMore();
          }}
        >
          {items.map((item) => {
            const meta = notificationMeta(item.type);
            const Icon = meta.icon;
            const row = (
              <div className="flex w-full items-start gap-2.5">
                <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", meta.color)} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className={cn("line-clamp-2 text-xs", item.unread ? "font-semibold text-white" : "font-medium text-slate-300")}>
                      {item.title}
                    </span>
                    {item.unread && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label={bn ? "নতুন" : "New"} />}
                  </div>
                  {item.body && <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">{item.body}</p>}
                  <p className="mt-1 text-[10px] text-slate-500">{notificationAgo(item.createdAt, lang)}</p>
                </div>
              </div>
            );
            const cls = cn("cursor-pointer rounded-lg px-2 py-2", item.unread ? "bg-white/[0.04]" : "opacity-80");
            return item.href ? (
              <DropdownMenuItem key={item.id} asChild className={cls} onSelect={() => onOpen(item)}>
                <Link href={item.href}>{row}</Link>
              </DropdownMenuItem>
            ) : (
              // No page to open: clicking only marks it read and keeps the menu open.
              <DropdownMenuItem
                key={item.id}
                className={cn(cls, "cursor-default")}
                onSelect={(e) => {
                  e.preventDefault();
                  onOpen(item);
                }}
              >
                {row}
              </DropdownMenuItem>
            );
          })}
          {loadingMore && (
            <div className="flex items-center justify-center py-2 text-xs text-muted-foreground">
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              {bn ? "লোড হচ্ছে..." : "Loading..."}
            </div>
          )}
        </div>
      )}
      <DropdownMenuSeparator />
      <DropdownMenuItem asChild className="cursor-pointer justify-center rounded-lg py-2 text-xs font-medium text-primary">
        <Link href={allHref}>{bn ? "সব নোটিফিকেশন দেখুন" : "View all notifications"}</Link>
      </DropdownMenuItem>
    </>
  );
}
