"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { subscribeChannel, watchConnection } from "@/lib/pusher-client";
import { ADMIN_ALERTS_CHANNEL } from "@/lib/realtime-channels";
import { Bell, BellPlus } from "lucide-react";
import { toast } from "@/lib/toast";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { NotificationMenuList, type BellItem } from "@/components/shared/notification-menu-list";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { localDigits, type Lang } from "@/lib/i18n";

interface AdminNotificationsResponse {
  pusher?: { key: string; cluster: string } | null;
  pendingTopups: number;
  pendingSupport: number;
  bellCount?: number;
  hasMore?: boolean;
  items: BellItem[];
}

/** A new bell row: id + time (a refreshed row, e.g. a new support message, counts as new again). */
const itemKey = (i: BellItem) => `${i.id}:${i.createdAt}`;

function playNotificationChime() {
  if (typeof window === "undefined") return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };
    playTone(880, now, 0.14);
    playTone(1174.66, now + 0.12, 0.2);
    setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 500);
  } catch {
    // ignore autoplay restrictions
  }
}

export function AdminAlertWatcher({
  lang,
  onPendingTopupsChange,
  onPendingSupportChange,
}: {
  lang: Lang;
  onPendingTopupsChange?: (count: number) => void;
  onPendingSupportChange?: (count: number) => void;
}) {
  const bn = lang === "bn";
  const router = useRouter();

  const [bellCount, setBellCount] = useState(0);
  const [items, setItems] = useState<BellItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [allowPromptOpen, setAllowPromptOpen] = useState(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    return Notification.permission;
  });
  const [pusherCfg, setPusherCfg] = useState<{ key: string; cluster: string } | null>(null);
  const seenRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  const enableNotifications = useCallback(async () => {
    playNotificationChime();
    if (typeof window === "undefined" || !("Notification" in window)) return;
    let perm = Notification.permission;
    if (perm === "default") {
      perm = await Notification.requestPermission();
      setNotifPermission(perm);
    }
    if (perm === "granted") {
      toast.success(bn ? "ব্রাউজার নোটিফিকেশন চালু হয়েছে" : "Browser notifications enabled");
    }
  }, [bn]);

  /** Toast (and a system notification when the tab is hidden) for a new bell row. */
  const announce = useCallback(
    (item: BellItem) => {
      playNotificationChime();
      const open = item.href ? { label: bn ? "দেখুন" : "Open", onClick: () => router.push(item.href!) } : undefined;
      toast.info(item.title, { description: item.body ?? undefined, duration: 8000, ...(open ? { action: open } : {}) });
      if (document.visibilityState !== "visible" && "Notification" in window && Notification.permission === "granted") {
        const notif = new Notification(item.title, { body: item.body ?? undefined, tag: `admin-${item.id}` });
        notif.onclick = () => {
          window.focus();
          if (item.href) router.push(item.href);
          notif.close();
        };
      }
    },
    [bn, router],
  );

  const poll = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/notifications?offset=0&limit=10", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as AdminNotificationsResponse;

      if (data.pusher !== undefined) setPusherCfg(data.pusher);
      setBellCount(data.bellCount ?? 0);
      setItems(data.items ?? []);
      setHasMore(Boolean(data.hasMore));
      onPendingTopupsChange?.(data.pendingTopups);
      onPendingSupportChange?.(data.pendingSupport ?? 0);

      const fresh = (data.items ?? []).filter((i) => i.unread && !seenRef.current.has(itemKey(i)));
      for (const i of data.items ?? []) seenRef.current.add(itemKey(i));
      // The first load only remembers what is already there.
      if (!initializedRef.current) {
        initializedRef.current = true;
        return;
      }
      if (fresh.length > 0) {
        announce(fresh[0]);
        router.refresh();
      }
    } catch {
      // ignore transient network errors
    } finally {
      setInitialLoading(false);
    }
  }, [announce, onPendingSupportChange, onPendingTopupsChange, router]);

  useEffect(() => {
    void poll();
  }, [poll]);

  useEffect(() => {
    if (!pusherCfg) return;
    let wasLive = true;
    let fallback: number | undefined;
    const startFallback = () => {
      if (fallback === undefined) fallback = window.setInterval(() => void poll(), 30_000);
    };
    const stopFallback = () => {
      if (fallback !== undefined) window.clearInterval(fallback);
      fallback = undefined;
    };
    // Every admin event is saved before it is sent, so one poll shows and toasts it.
    const refresh = () => void poll();
    const off = subscribeChannel(pusherCfg, ADMIN_ALERTS_CHANNEL, {
      alert: refresh,
      "ai-key": refresh,
      renewal: refresh,
      "pusher:subscription_error": startFallback,
    });
    // Socket down → poll every 30s; back up → catch up once and stop polling.
    const offConnection = watchConnection(pusherCfg, (live) => {
      if (live) {
        stopFallback();
        if (!wasLive) void poll();
      } else {
        startFallback();
      }
      wasLive = live;
    });
    return () => {
      off();
      offConnection();
      stopFallback();
    };
  }, [pusherCfg, poll]);

  // No Pusher at all: poll every 30s while the tab is open.
  useEffect(() => {
    if (pusherCfg || initialLoading) return;
    const t = window.setInterval(() => void poll(), 30_000);
    return () => window.clearInterval(t);
  }, [pusherCfg, initialLoading, poll]);

  function loadMore() {
    setLoadingMore(true);
    void fetch(`/api/admin/notifications?offset=${items.length}&limit=10`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<AdminNotificationsResponse>) : null))
      .then((data) => {
        if (!data) return;
        setItems((prev) => {
          const have = new Set(prev.map((p) => p.id));
          return [...prev, ...(data.items ?? []).filter((i) => !have.has(i.id))];
        });
        setHasMore(Boolean(data.hasMore));
      })
      .catch(() => undefined)
      .finally(() => setLoadingMore(false));
  }

  function markRead(id?: string) {
    setItems((prev) => prev.map((i) => (!id || i.id === id ? { ...i, unread: false } : i)));
    setBellCount((c) => (id ? Math.max(0, c - 1) : 0));
    void fetch("/api/admin/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(id ? { id } : {}),
    })
      .then((r) => (r.ok ? (r.json() as Promise<{ bellCount?: number }>) : null))
      .then((d) => {
        if (typeof d?.bellCount === "number") setBellCount(d.bellCount);
      })
      .catch(() => undefined)
      .finally(() => void poll());
  }

  return (
    <>
      <DropdownMenu
        open={menuOpen}
        onOpenChange={(nextOpen) => {
          if (nextOpen && notifPermission === "default") {
            void enableNotifications();
            setMenuOpen(true);
            return;
          }
          if (nextOpen && notifPermission === "denied") {
            setAllowPromptOpen(true);
            return;
          }
          setMenuOpen(nextOpen);
        }}
      >
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={bn ? "নোটিফিকেশন" : "Notifications"}
            title={bellCount > 0 ? (bn ? `${localDigits(bellCount, lang)}টি নতুন নোটিফিকেশন` : `${bellCount} new notification(s)`) : bn ? "নোটিফিকেশন" : "Notifications"}
            className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Bell className="h-4 w-4" />
            {bellCount > 0 && (
              <span className="absolute -right-1 -top-1 flex min-w-[18px] items-center justify-center rounded-full bg-gradient-to-r from-[#f59e0b] to-[#ff4f8b] px-1 py-0.5 text-[10px] font-bold leading-none text-white shadow">
                {localDigits(bellCount > 99 ? "99+" : bellCount, lang)}
              </span>
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[22rem] max-w-[calc(100vw-1rem)] p-1.5">
          <NotificationMenuList
            lang={lang}
            items={items}
            unreadCount={bellCount}
            loading={initialLoading}
            loadingMore={loadingMore}
            hasMore={hasMore}
            onLoadMore={loadMore}
            onOpen={(item) => {
              if (item.unread) markRead(item.id);
            }}
            onMarkAll={() => markRead()}
            allHref="/admin/notifications"
          />
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={allowPromptOpen} onOpenChange={setAllowPromptOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BellPlus className="h-5 w-5 text-amber-300" />
              {bn ? "ব্রাউজার নোটিফিকেশন ব্লক করা আছে" : "Browser Notifications Blocked"}
            </DialogTitle>
            <DialogDescription>
              {bn
                ? "আপনি আগে ব্রাউজারে নোটিফিকেশন Block করেছিলেন, তাই ব্রাউজারের Allow পপআপ অটো দেখানো যাচ্ছে না। চালু করতে নিচের ৩টি ধাপ অনুসরণ করুন:"
                : "Notifications were previously blocked in your browser, so the native Allow prompt cannot reopen automatically. Follow these 3 steps to enable them:"}
            </DialogDescription>
          </DialogHeader>
          <ol className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-3.5 text-xs leading-relaxed text-slate-200">
            <li>
              <span className="font-semibold text-white">1.</span>{" "}
              {bn
                ? "ব্রাউজারের অ্যাড্রেস বারের বাম পাশে থাকা Lock (🔒) বা Site Settings আইকনে ক্লিক করুন।"
                : "Click the Lock (🔒) or Site Settings icon on the left of your browser address bar."}
            </li>
            <li>
              <span className="font-semibold text-white">2.</span>{" "}
              {bn
                ? "Notifications অপশনটি Block থেকে পরিবর্তন করে Allow (বা Ask) সিলেক্ট করুন।"
                : "Find Notifications and change it from Block to Allow (or Ask)."}
            </li>
            <li>
              <span className="font-semibold text-white">3.</span>{" "}
              {bn
                ? "সেটিংস সেভ করে নিচের 'রিলোড করুন' বাটনে ক্লিক করুন।"
                : "Save the setting and click 'Reload Page' below."}
            </li>
          </ol>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setAllowPromptOpen(false);
                setMenuOpen(true);
              }}
            >
              {bn ? "পরে" : "Later"}
            </Button>
            <Button
              type="button"
              onClick={() => {
                window.location.reload();
              }}
            >
              {bn ? "রিলোড করুন" : "Reload Page"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
