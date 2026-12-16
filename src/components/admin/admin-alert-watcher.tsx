"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { subscribeChannel, watchConnection } from "@/lib/pusher-client";
import { ADMIN_ALERTS_CHANNEL } from "@/lib/realtime-channels";
import { Bell, BellPlus, CalendarClock, CheckCheck, Clock, Headset, Loader2 } from "lucide-react";
import { toast } from "@/lib/toast";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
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
import { formatMoney, formatNumber } from "@/lib/utils";

interface AdminTopupItem {
  kind: "topup";
  id: string;
  rawId: string;
  href: string;
  workspaceName: string;
  requesterName: string;
  packageName: string;
  amountBdt: number;
  credits: number;
  transactionId: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  unread: boolean;
  sortAt: string;
}

interface AdminSupportItem {
  kind: "support";
  id: string;
  rawId: string;
  href: string;
  workspaceName: string;
  userName: string;
  reason: string;
  unreadByAdmin: number;
  unread: boolean;
  sortAt: string;
}

interface AdminRenewalItem {
  kind: "renewal";
  id: string;
  rawId: string;
  href: string;
  title: string;
  amountBdt: number;
  /** YYYY-MM-DD */
  renewsAt: string;
  daysLeft: number;
  unread: boolean;
  sortAt: string;
}

type AdminNotificationItem = AdminTopupItem | AdminSupportItem | AdminRenewalItem;

/** Changes when a renewal moves closer (a week, tomorrow, today, overdue), so each step alerts once. */
const renewalStep = (daysLeft: number) => (daysLeft < 0 ? "over" : daysLeft <= 1 ? String(daysLeft) : "week");

interface AdminNotificationsResponse {
  pusher?: { key: string; cluster: string } | null;
  pendingTopups: number;
  pendingSupport: number;
  pendingRenewals?: number;
  bellCount?: number;
  hasMore?: boolean;
  items: AdminNotificationItem[];
}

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
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);

  const daysText = (d: number) =>
    d < 0 ? (bn ? "মেয়াদ শেষ" : "Overdue") : d === 0 ? (bn ? "আজ" : "Today") : d === 1 ? (bn ? "কাল" : "Tomorrow") : bn ? `${n(d)} দিন বাকি` : `${d} days left`;
  const renewalTitle = (r: AdminRenewalItem) =>
    r.daysLeft < 0
      ? bn
        ? `"${r.title}" এর রিনিউয়ের তারিখ পার হয়ে গেছে`
        : `"${r.title}" is past its renewal date`
      : r.daysLeft === 0
        ? bn
          ? `আজ "${r.title}" রিনিউ করতে হবে`
          : `"${r.title}" renews today`
        : r.daysLeft === 1
          ? bn
            ? `কাল "${r.title}" রিনিউ করতে হবে`
            : `"${r.title}" renews tomorrow`
          : bn
            ? `${n(r.daysLeft)} দিন পর "${r.title}" রিনিউ করতে হবে`
            : `"${r.title}" renews in ${r.daysLeft} days`;

  const [pendingCount, setPendingCount] = useState(0);
  const [supportCount, setSupportCount] = useState(0);
  const [renewalCount, setRenewalCount] = useState(0);
  const [items, setItems] = useState<AdminNotificationItem[]>([]);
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
  const seenIdsRef = useRef<Set<string>>(new Set());
  const seenSupportRef = useRef<Map<string, string>>(new Map());
  const seenRenewalRef = useRef<Map<string, string>>(new Map());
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
      toast.success(bn ? "ব্রাউজার নোটিফিকেশন চালু হয়েছে" : "Browser notifications enabled");
    }
  }, [bn]);

  const poll = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/notifications?offset=0&limit=8", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as AdminNotificationsResponse;

      if (data.pusher !== undefined) setPusherCfg(data.pusher);
      setPendingCount(data.pendingTopups);
      setSupportCount(data.pendingSupport ?? 0);
      setRenewalCount(data.pendingRenewals ?? 0);
      setItems(data.items ?? []);
      setHasMore(Boolean(data.hasMore));
      onPendingTopupsChange?.(data.pendingTopups);
      onPendingSupportChange?.(data.pendingSupport ?? 0);

      const unreadTopups = (data.items ?? []).filter((i): i is AdminTopupItem => i.kind === "topup" && i.unread);
      const unreadSupport = (data.items ?? []).filter((i): i is AdminSupportItem => i.kind === "support" && i.unread);
      const renewals = (data.items ?? []).filter((i): i is AdminRenewalItem => i.kind === "renewal");

      if (!initializedRef.current) {
        for (const a of unreadTopups) seenIdsRef.current.add(a.rawId);
        for (const s of unreadSupport) seenSupportRef.current.set(s.rawId, s.sortAt);
        for (const r of renewals) seenRenewalRef.current.set(r.rawId, renewalStep(r.daysLeft));
        initializedRef.current = true;
        return;
      }

      const freshTopups = unreadTopups.filter((a) => !seenIdsRef.current.has(a.rawId));
      const freshSupport = unreadSupport.filter((s) => seenSupportRef.current.get(s.rawId) !== s.sortAt);
      const freshRenewals = renewals.filter((r) => seenRenewalRef.current.get(r.rawId) !== renewalStep(r.daysLeft));

      if (freshRenewals.length > 0) {
        for (const r of freshRenewals) seenRenewalRef.current.set(r.rawId, renewalStep(r.daysLeft));
        playNotificationChime();
        const r = freshRenewals[0];
        const title = renewalTitle(r);
        const desc = `${localDigits(r.renewsAt.split("-").reverse().join("/"), lang)} · ${money(r.amountBdt)}`;
        toast.warning(title, {
          description: desc,
          action: { label: bn ? "হিসাব দেখুন" : "Open", onClick: () => router.push(r.href) },
        });
        if (document.visibilityState !== "visible" && "Notification" in window && Notification.permission === "granted") {
          const notif = new Notification(title, { body: desc, tag: `admin-renewal-${r.rawId}` });
          notif.onclick = () => {
            window.focus();
            router.push(r.href);
            notif.close();
          };
        }
      }

      if (freshTopups.length > 0 || freshSupport.length > 0) {
        for (const a of freshTopups) seenIdsRef.current.add(a.rawId);
        for (const s of freshSupport) seenSupportRef.current.set(s.rawId, s.sortAt);
        playNotificationChime();

        if (freshTopups.length > 0) {
          const latest = freshTopups[0];
          const title = bn
            ? `নতুন টপ-আপ রিকোয়েস্ট: ${latest.workspaceName} (${money(latest.amountBdt)})`
            : `New top-up request: ${latest.workspaceName} (${money(latest.amountBdt)})`;
          const desc = `TrxID: ${latest.transactionId} · +${n(latest.credits)} ${bn ? "ক্রেডিট" : "credits"}`;
          toast.info(title, {
            description: desc,
            action: {
              label: bn ? "দেখুন" : "Review",
              onClick: () => router.push("/admin/topups"),
            },
          });
          if (document.visibilityState !== "visible" && typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
            const notif = new Notification(title, { body: desc, tag: `admin-topup-${latest.rawId}` });
            notif.onclick = () => {
              window.focus();
              router.push("/admin/topups");
              notif.close();
            };
          }
        }

        if (freshSupport.length > 0) {
          const latestSup = freshSupport[0];
          const title = bn
            ? `সাপোর্ট হ্যান্ডওভার: ${latestSup.workspaceName}`
            : `Support handover: ${latestSup.workspaceName}`;
          toast.info(title, {
            description: latestSup.reason,
            action: {
              label: bn ? "চ্যাট দেখুন" : "Open chat",
              onClick: () => router.push(latestSup.href),
            },
          });
          if (document.visibilityState !== "visible" && typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
            const notif = new Notification(title, { body: latestSup.reason, tag: `admin-support-${latestSup.rawId}` });
            notif.onclick = () => {
              window.focus();
              router.push(latestSup.href);
              notif.close();
            };
          }
        }
        router.refresh();
      }
    } catch {
      // ignore transient network errors
    } finally {
      setInitialLoading(false);
    }
  }, [bn, lang, onPendingSupportChange, onPendingTopupsChange, router]);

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
    const off = subscribeChannel(pusherCfg, ADMIN_ALERTS_CHANNEL, {
      alert: () => {
        void poll();
      },
      // A key in the AI key pool hit its limit or stopped working (src/lib/ai-keys.ts).
      "ai-key": (data: unknown) => {
        const d = (data ?? {}) as { titleBn?: string; titleEn?: string; detail?: string; detailBn?: string };
        const detail = (bn ? d.detailBn : undefined) ?? d.detail;
        const title = (bn ? d.titleBn : d.titleEn) ?? (bn ? "AI key এর সমস্যা" : "AI key problem");
        playNotificationChime();
        toast.warning(title, {
          description: detail,
          action: { label: bn ? "দেখুন" : "Open", onClick: () => router.push("/admin/ai-keys") },
        });
        if (document.visibilityState !== "visible" && "Notification" in window && Notification.permission === "granted") {
          const notif = new Notification(title, { body: detail, tag: "admin-ai-key" });
          notif.onclick = () => {
            window.focus();
            router.push("/admin/ai-keys");
            notif.close();
          };
        }
      },
      // A renewal is 7 days or 1 day away (src/lib/finance.ts); the poll shows the alert.
      renewal: () => {
        void poll();
      },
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
  }, [pusherCfg, poll, bn, router]);

  const totalBell = pendingCount + supportCount + renewalCount;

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
            aria-label={bn ? "সুপার অ্যাডমিন নোটিফিকেশন" : "Super Admin notifications"}
            className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Bell className="h-4 w-4" />
            {totalBell > 0 && (
              <span className="absolute -right-1 -top-1 flex min-w-[18px] items-center justify-center rounded-full bg-gradient-to-r from-[#f59e0b] to-[#ff4f8b] px-1 py-0.5 text-[10px] font-bold leading-none text-white shadow">
                {localDigits(totalBell > 99 ? "99+" : totalBell, lang)}
              </span>
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-80 p-1.5">
          <DropdownMenuLabel className="flex items-center justify-between gap-2 px-2 py-1.5 text-xs">
            <div className="flex items-center gap-2">
              <span>{bn ? "অ্যাডমিন নোটিফিকেশন" : "Admin notifications"}</span>
              {totalBell > 0 && (
                <Badge variant="warning" className="text-[10px]">
                  {n(totalBell)}
                </Badge>
              )}
            </div>
            {supportCount > 0 && (
              <button
                type="button"
                onClick={async () => {
                  setSupportCount(0);
                  onPendingSupportChange?.(0);
                  setItems((prev) =>
                    prev.map((item) => (item.kind === "support" ? { ...item, unread: false, unreadByAdmin: 0 } : item)),
                  );
                  await fetch("/api/admin/notifications", { method: "POST" }).catch(() => undefined);
                  router.refresh();
                }}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-primary transition hover:bg-white/[0.06]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {bn ? "সব পঠিত" : "Mark read"}
              </button>
            )}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {initialLoading && items.length === 0 ? (
            <div className="flex items-center justify-center px-3 py-6 text-xs text-muted-foreground">
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              {bn ? "লোড হচ্ছে..." : "Loading..."}
            </div>
          ) : items.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-muted-foreground">
              {bn ? "কোনো পেন্ডিং অ্যালার্ট নেই" : "No pending alerts"}
            </div>
          ) : (
            <div
              className="max-h-72 overflow-y-auto"
              onScroll={(e) => {
                const el = e.currentTarget;
                if (!hasMore || loadingMore) return;
                if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) {
                  setLoadingMore(true);
                  void fetch(`/api/admin/notifications?offset=${items.filter((i) => i.kind !== "renewal").length}&limit=8`, { cache: "no-store" })
                    .then((r) => (r.ok ? (r.json() as Promise<AdminNotificationsResponse>) : null))
                    .then((data) => {
                      if (!data) return;
                      setItems((prev) => {
                        const existingIds = new Set(prev.map((p) => p.id));
                        return [...prev, ...(data.items ?? []).filter((i) => !existingIds.has(i.id))];
                      });
                      setHasMore(Boolean(data.hasMore));
                    })
                    .catch(() => undefined)
                    .finally(() => setLoadingMore(false));
                }
              }}
            >
              {items.map((item) =>
                item.kind === "renewal" ? (
                  <DropdownMenuItem key={item.id} asChild className="cursor-pointer rounded-lg bg-white/[0.03] p-2.5">
                    <Link href={item.href} className="flex flex-col items-start gap-1">
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-white">
                          <CalendarClock className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                          <span className="truncate">{item.title}</span>
                        </span>
                        <Badge variant={item.daysLeft <= 1 ? "destructive" : "warning"} className="shrink-0 text-[10px]">
                          {daysText(item.daysLeft)}
                        </Badge>
                      </div>
                      <p className="w-full truncate text-[11px] text-slate-400">
                        {bn ? "রিনিউ" : "Renews"} {localDigits(item.renewsAt.split("-").reverse().join("/"), lang)} · {money(item.amountBdt)}
                      </p>
                    </Link>
                  </DropdownMenuItem>
                ) : item.kind === "support" ? (
                  <DropdownMenuItem
                    key={item.id}
                    asChild
                    className={`cursor-pointer rounded-lg p-2.5 ${item.unread ? "bg-white/[0.03]" : "opacity-70"}`}
                  >
                    <Link href={item.href} className="flex flex-col items-start gap-1">
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 truncate text-xs font-semibold text-white">
                          <Headset className="h-3.5 w-3.5 text-amber-400" />
                          <span className="truncate">{item.workspaceName}</span>
                        </span>
                        {item.unread ? (
                          <Badge variant="warning" className="text-[10px]">
                            {bn ? "সাপোর্ট" : "Support"}
                          </Badge>
                        ) : (
                          <span className="text-[10px] text-muted-foreground">{bn ? "পঠিত" : "Read"}</span>
                        )}
                      </div>
                      <p className="w-full truncate text-[11px] text-slate-400">{item.reason}</p>
                    </Link>
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem
                    key={item.id}
                    asChild
                    className={`cursor-pointer rounded-lg p-2.5 ${item.unread ? "bg-white/[0.03]" : "opacity-70"}`}
                  >
                    <Link href={item.href} className="flex flex-col items-start gap-1">
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-white">{item.workspaceName}</span>
                        <Badge
                          variant={
                            item.status === "APPROVED"
                              ? "success"
                              : item.status === "REJECTED"
                                ? "destructive"
                                : "warning"
                          }
                          className="shrink-0 text-[10px]"
                        >
                          {item.status === "APPROVED"
                            ? bn
                              ? "অ্যাপ্রুভড"
                              : "Approved"
                            : item.status === "REJECTED"
                              ? bn
                                ? "রিজেক্টেড"
                                : "Rejected"
                              : money(item.amountBdt)}
                        </Badge>
                      </div>
                      <div className="flex w-full items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1 font-mono text-pink-300">
                          <Clock className="h-3 w-3" /> {item.transactionId}
                        </span>
                        <span className="tabular-nums">
                          +{n(item.credits)} {bn ? "ক্রেডিট" : "credits"}
                        </span>
                      </div>
                    </Link>
                  </DropdownMenuItem>
                ),
              )}
              {loadingMore && (
                <div className="flex items-center justify-center py-2 text-xs text-muted-foreground">
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  {bn ? "লোড হচ্ছে..." : "Loading..."}
                </div>
              )}
            </div>
          )}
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
