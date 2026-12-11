"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Pusher from "pusher-js";
import { Bell, BellPlus, CheckCheck, MessageSquareWarning } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { localDigits, type Lang } from "@/lib/i18n";

interface HumanAlert {
  id: string;
  customerName: string;
  channelType?: string;
  unreadCount?: number;
  takeoverReason?: string | null;
  preview: string;
  eventKey: string;
  isHandoff?: boolean;
  lastMessageAt?: string;
}

interface AnnouncementAlert {
  id: string;
  title: string;
  preview: string;
  category: string;
}

interface HumanPollResponse {
  workspaceId?: string;
  pusher?: { key: string; cluster: string } | null;
  vapidPublicKey?: string | null;
  totalUnread: number;
  humanUnreadCount: number;
  unseenOrders?: number;
  unseenBookings?: number;
  unrepliedComments?: number;
  unreadAnnouncements?: number;
  latestAnnouncement?: AnnouncementAlert | null;
  alerts: HumanAlert[];
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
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
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };

    playTone(880, now, 0.16);
    playTone(1174.66, now + 0.14, 0.24);
    setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 600);
  } catch {
    // Ignore autoplay restriction errors until user interacts
  }
}

async function registerWebPushSubscription(vapidPublicKey: string): Promise<boolean> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    return false;
  }
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }

  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return false;

  const res = await fetch("/api/notifications/push-subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint: json.endpoint,
      keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
    }),
  });
  return res.ok;
}

export function HumanAlertWatcher({
  lang,
  onUnreadChange,
  onUnseenOrdersChange,
  onUnseenBookingsChange,
  onUnrepliedCommentsChange,
  onUnreadAnnouncementsChange,
  onAiOrderCreated,
  onAiBookingCreated,
}: {
  lang: Lang;
  onUnreadChange?: (totalUnread: number) => void;
  onUnseenOrdersChange?: (unseenOrders: number) => void;
  onUnseenBookingsChange?: (unseenBookings: number) => void;
  onUnrepliedCommentsChange?: (unrepliedComments: number) => void;
  onUnreadAnnouncementsChange?: (unreadAnnouncements: number) => void;
  onAiOrderCreated?: () => void;
  onAiBookingCreated?: () => void;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const [humanUnread, setHumanUnread] = useState(0);
  const [alerts, setAlerts] = useState<HumanAlert[]>([]);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [pusherCfg, setPusherCfg] = useState<{ key: string; cluster: string } | null>(null);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);

  const initializedRef = useRef(false);
  const seenKeysRef = useRef<Set<string>>(new Set());
  const seenAnnouncementIdsRef = useRef<Set<string>>(new Set());
  const triggerAlertRef = useRef<(alert: HumanAlert) => void>(() => undefined);
  const triggerAnnouncementRef = useRef<(a: AnnouncementAlert) => void>(() => undefined);
  const onUnreadChangeRef = useRef(onUnreadChange);
  const onUnseenOrdersChangeRef = useRef(onUnseenOrdersChange);
  const onUnseenBookingsChangeRef = useRef(onUnseenBookingsChange);
  const onUnrepliedCommentsChangeRef = useRef(onUnrepliedCommentsChange);
  const onUnreadAnnouncementsChangeRef = useRef(onUnreadAnnouncementsChange);
  const onAiOrderCreatedRef = useRef(onAiOrderCreated);
  const onAiBookingCreatedRef = useRef(onAiBookingCreated);

  useEffect(() => {
    onUnreadChangeRef.current = onUnreadChange;
    onUnseenOrdersChangeRef.current = onUnseenOrdersChange;
    onUnseenBookingsChangeRef.current = onUnseenBookingsChange;
    onUnrepliedCommentsChangeRef.current = onUnrepliedCommentsChange;
    onUnreadAnnouncementsChangeRef.current = onUnreadAnnouncementsChange;
    onAiOrderCreatedRef.current = onAiOrderCreated;
    onAiBookingCreatedRef.current = onAiBookingCreated;
  }, [onUnreadChange, onUnseenOrdersChange, onUnseenBookingsChange, onUnrepliedCommentsChange, onUnreadAnnouncementsChange, onAiOrderCreated, onAiBookingCreated]);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotifPermission(Notification.permission);
    }
  }, []);

  const triggerInAppAlert = useCallback(
    (alert: HumanAlert) => {
      if (seenKeysRef.current.has(alert.eventKey)) return;
      seenKeysRef.current.add(alert.eventKey);

      playNotificationChime();
      const title = alert.isHandoff
        ? bn
          ? `AI হ্যান্ডঅফ: ${alert.customerName}`
          : `AI handoff: ${alert.customerName}`
        : bn
          ? `হিউম্যান রিপ্লাই প্রয়োজন: ${alert.customerName}`
          : `Human attention needed: ${alert.customerName}`;
      const body = alert.preview
        ? alert.preview.slice(0, 120)
        : bn
          ? "কাস্টমারের নতুন মেসেজ এসেছে বা AI হ্যান্ডঅফ করেছে।"
          : "New message in human takeover or AI handoff.";

      toast.warning(title, {
        description: body,
        duration: 7000,
        action: {
          label: bn ? "দেখুন" : "Open",
          onClick: () => router.push(`/dashboard/inbox?c=${alert.id}`),
        },
      });

      if (
        typeof document !== "undefined" &&
        document.visibilityState !== "visible" &&
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted" &&
        !("serviceWorker" in navigator && vapidPublicKey)
      ) {
        const n = new Notification(title, { body, tag: `human-${alert.id}` });
        n.onclick = () => {
          window.focus();
          router.push(`/dashboard/inbox?c=${alert.id}`);
          n.close();
        };
      }

      router.refresh();
    },
    [bn, router, vapidPublicKey],
  );

  useEffect(() => {
    triggerAlertRef.current = triggerInAppAlert;
  }, [triggerInAppAlert]);

  const triggerAnnouncementAlert = useCallback(
    (ann: AnnouncementAlert) => {
      if (seenAnnouncementIdsRef.current.has(ann.id)) return;
      seenAnnouncementIdsRef.current.add(ann.id);
      playNotificationChime();
      toast.info(bn ? `নতুন ঘোষণা: ${ann.title}` : `New announcement: ${ann.title}`, {
        description: ann.preview,
        duration: 8000,
        action: {
          label: bn ? "দেখুন" : "View",
          onClick: () => router.push("/dashboard/announcements"),
        },
      });
      router.refresh();
    },
    [bn, router],
  );

  useEffect(() => {
    triggerAnnouncementRef.current = triggerAnnouncementAlert;
  }, [triggerAnnouncementAlert]);

  useEffect(() => {
    if (notifPermission === "granted" && vapidPublicKey) {
      void registerWebPushSubscription(vapidPublicKey).catch(() => undefined);
    }
  }, [notifPermission, vapidPublicKey]);

  async function enableNotifications() {
    playNotificationChime();
    if (typeof window === "undefined" || !("Notification" in window)) {
      toast.info(bn ? "সাউন্ড অ্যালার্ট চালু আছে" : "Sound alerts enabled");
      return;
    }

    let perm = Notification.permission;
    if (perm === "default") {
      perm = await Notification.requestPermission();
      setNotifPermission(perm);
    }

    if (perm === "denied") {
      toast.error(
        bn
          ? "ব্রাউজারে নোটিফিকেশন ব্লক করা আছে — সাইট সেটিংস থেকে Allow করুন।"
          : "Notifications are blocked in your browser settings.",
      );
      return;
    }

    if (perm === "granted") {
      if (vapidPublicKey) {
        try {
          const ok = await registerWebPushSubscription(vapidPublicKey);
          if (ok) {
            toast.success(
              bn
                ? "ব্যাকগ্রাউন্ড সিস্টেম পুশ নোটিফিকেশন ও সাউন্ড চালু হয়েছে!"
                : "Background system push notifications & sound enabled!",
            );
            return;
          }
        } catch {
          // Fall through to standard granted toast
        }
      }
      toast.success(bn ? "পুশ নোটিফিকেশন ও সাউন্ড চালু আছে" : "Push notifications & sound are active");
    }
  }

  // Sync counts once on mount and on route/chat navigation; only poll (8s) if Pusher is not configured
  useEffect(() => {
    let active = true;
    let fallbackTimer: ReturnType<typeof setInterval> | null = null;

    async function fetchOnce(): Promise<boolean> {
      try {
        const res = await fetch("/api/notifications/human", { cache: "no-store" });
        if (!res.ok) return false;
        const data = (await res.json()) as HumanPollResponse;
        if (!active) return false;

        if (data.workspaceId) setWorkspaceId((prev) => (prev === data.workspaceId ? prev : data.workspaceId!));
        if (data.pusher) {
          setPusherCfg((prev) =>
            prev?.key === data.pusher!.key && prev?.cluster === data.pusher!.cluster ? prev : data.pusher!,
          );
        }
        if (data.vapidPublicKey) {
          setVapidPublicKey((prev) => (prev === data.vapidPublicKey ? prev : data.vapidPublicKey!));
        }

        setHumanUnread(data.humanUnreadCount);
        setAlerts(data.alerts);
        onUnreadChangeRef.current?.(data.totalUnread);
        onUnseenOrdersChangeRef.current?.(data.unseenOrders ?? 0);
        onUnseenBookingsChangeRef.current?.(data.unseenBookings ?? 0);
        onUnrepliedCommentsChangeRef.current?.(data.unrepliedComments ?? 0);
        onUnreadAnnouncementsChangeRef.current?.(data.unreadAnnouncements ?? 0);

        if (!initializedRef.current) {
          for (const alert of data.alerts) {
            seenKeysRef.current.add(alert.eventKey);
          }
          if (data.latestAnnouncement) {
            seenAnnouncementIdsRef.current.add(data.latestAnnouncement.id);
          }
          initializedRef.current = true;
        } else {
          const freshAlerts = data.alerts.filter((a) => !seenKeysRef.current.has(a.eventKey));
          if (freshAlerts.length > 0) {
            triggerAlertRef.current(freshAlerts[0]);
            for (const a of data.alerts) seenKeysRef.current.add(a.eventKey);
          }
          if (data.latestAnnouncement && !seenAnnouncementIdsRef.current.has(data.latestAnnouncement.id)) {
            triggerAnnouncementRef.current(data.latestAnnouncement);
          }
        }

        return Boolean(data.pusher);
      } catch {
        return false;
      }
    }

    void fetchOnce().then((hasPusher) => {
      if (!active || hasPusher) return;
      fallbackTimer = setInterval(() => {
        void fetchOnce();
      }, 8000);
    });

    return () => {
      active = false;
      if (fallbackTimer) clearInterval(fallbackTimer);
    };
  }, [routeKey]);

  // Real-time Pusher socket subscription
  useEffect(() => {
    if (!workspaceId || !pusherCfg) return;
    const pusher = new Pusher(pusherCfg.key, { cluster: pusherCfg.cluster });
    const channel = pusher.subscribe(`workspace-${workspaceId}`);

    channel.bind("human-alert", (payload: HumanAlert) => {
      setAlerts((prev) => {
        const existing = prev.find((a) => a.id === payload.id);
        const nextCount = (existing?.unreadCount ?? 0) + 1;
        const updated: HumanAlert = { ...payload, unreadCount: nextCount };
        const nextList = [updated, ...prev.filter((a) => a.id !== payload.id)].slice(0, 10);
        setHumanUnread(nextList.length);
        return nextList;
      });
      void fetch("/api/notifications/human", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<HumanPollResponse>) : null))
        .then((data) => {
          if (!data) return;
          setHumanUnread(data.humanUnreadCount);
          setAlerts(data.alerts);
          onUnreadChangeRef.current?.(data.totalUnread);
        })
        .catch(() => undefined);
      triggerAlertRef.current(payload);
    });

    channel.bind("ai-order", () => {
      onAiOrderCreatedRef.current?.();
    });

    channel.bind("ai-booking", () => {
      onAiBookingCreatedRef.current?.();
    });

    const annChannel = pusher.subscribe("platform-announcements");
    annChannel.bind("announcement", (payload: AnnouncementAlert) => {
      void fetch("/api/notifications/human", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<HumanPollResponse>) : null))
        .then((data) => {
          if (data) onUnreadAnnouncementsChangeRef.current?.(data.unreadAnnouncements ?? 0);
        })
        .catch(() => undefined);
      triggerAnnouncementRef.current(payload);
    });

    return () => {
      channel.unbind_all();
      annChannel.unbind_all();
      pusher.unsubscribe(`workspace-${workspaceId}`);
      pusher.unsubscribe("platform-announcements");
      pusher.disconnect();
    };
  }, [workspaceId, pusherCfg]);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={bn ? "নোটিফিকেশন" : "Notifications"}
          title={
            humanUnread > 0
              ? bn
                ? `${localDigits(humanUnread, lang)}টি নোটিফিকেশন`
                : `${humanUnread} notification(s)`
              : bn
                ? "নোটিফিকেশন"
                : "Notifications"
          }
          className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white"
        >
          <Bell className="h-4 w-4" />
          {humanUnread > 0 && (
            <span className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-gradient-to-r from-[#ff4f8b] to-[#ff7a45] px-1 text-center text-[10px] font-bold leading-[18px] text-white ring-2 ring-[#06070b]">
              {localDigits(humanUnread > 99 ? "99+" : humanUnread, lang)}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span>{bn ? "নোটিফিকেশন" : "Notifications"}</span>
            {humanUnread > 0 && (
              <Badge variant="default" className="text-[10px]">
                {localDigits(humanUnread, lang)} {bn ? "নতুন" : "new"}
              </Badge>
            )}
          </div>
          {(humanUnread > 0 || alerts.length > 0) && (
            <button
              type="button"
              onClick={async () => {
                setHumanUnread(0);
                setAlerts([]);
                onUnreadChangeRef.current?.(0);
                await fetch("/api/notifications/human", { method: "POST" }).catch(() => undefined);
                router.refresh();
              }}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-primary transition hover:bg-white/[0.06]"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              {bn ? "সব পঠিত" : "Mark as read"}
            </button>
          )}
        </DropdownMenuLabel>
        {notifPermission !== "unsupported" && notifPermission !== "granted" && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                void enableNotifications();
              }}
              className="gap-2 text-amber-200 focus:text-amber-100"
            >
              <BellPlus className="h-4 w-4 shrink-0" />
              <span className="text-xs font-medium">
                {bn ? "সিস্টেম পুশ ও সাউন্ড চালু করুন" : "Enable system push & sound"}
              </span>
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        {alerts.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-muted-foreground">
            {bn ? "কোনো পেন্ডিং হিউম্যান অ্যালার্ট নেই" : "No pending human alerts"}
          </div>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            {alerts.map((alert) => (
              <DropdownMenuItem
                key={alert.id}
                onSelect={() => router.push(`/dashboard/inbox?c=${alert.id}`)}
                className="flex cursor-pointer flex-col items-start gap-1 py-2.5"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 truncate font-medium text-white">
                    <MessageSquareWarning className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span className="truncate">{alert.customerName}</span>
                  </span>
                  <Badge variant="warning" className="shrink-0 text-[10px]">
                    {alert.isHandoff
                      ? bn
                        ? "হ্যান্ডঅফ"
                        : "Handoff"
                      : bn
                        ? `${localDigits(alert.unreadCount ?? 1, lang)} নতুন`
                        : `${alert.unreadCount ?? 1} new`}
                  </Badge>
                </div>
                {alert.preview && <p className="line-clamp-2 w-full text-xs text-muted-foreground">{alert.preview}</p>}
              </DropdownMenuItem>
            ))}
          </div>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="justify-center text-xs font-medium text-indigo-300">
          <Link href="/dashboard/inbox">{bn ? "ইনবক্সে সব দেখুন" : "View all in Inbox"}</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
