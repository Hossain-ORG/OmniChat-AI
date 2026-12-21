"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { subscribeChannel, watchConnection } from "@/lib/pusher-client";
import { ANNOUNCEMENTS_CHANNEL, workspaceChannel } from "@/lib/realtime-channels";
import { Bell, BellPlus } from "lucide-react";
import { toast } from "@/lib/toast";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { NotificationMenuList, type BellItem } from "@/components/shared/notification-menu-list";
import type { NotificationType } from "@/lib/notification-prefs";
import { clientHasModule, clientIsOwner, clientUserId, isMutedOnClient, setAllowedModules, setClientRole, setClientUserId, setMutedNotifications, setQuietHours } from "@/lib/notification-mute-client";
import { playNotificationChime } from "@/lib/notification-sound";
import { emitLiveEvent, setLiveEventsConnected } from "@/lib/live-events";

interface HumanAlert {
  kind?: "human" | "topup";
  id: string;
  href?: string;
  customerName: string;
  channelType?: string;
  unread?: boolean;
  unreadCount?: number;
  takeoverReason?: string | null;
  topupStatus?: "APPROVED" | "REJECTED";
  credits?: number;
  amountBdt?: number;
  adminNote?: string | null;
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
  mutedNotifications?: string[];
  quietHours?: { start: number; end: number } | null;
  modules?: string[];
  role?: string;
  userId?: string;
  totalUnread: number;
  humanUnreadCount: number;
  bellCount?: number;
  unseenOrders?: number;
  unseenBookings?: number;
  unrepliedComments?: number;
  unreadAnnouncements?: number;
  unseenTopups?: number;
  hasMore?: boolean;
  latestAnnouncement?: AnnouncementAlert | null;
  /** Stored notifications this member may see (src/lib/notification-store.ts). */
  items: BellItem[];
}

/** A new bell row: id + time (a refreshed row, e.g. a new message in the same chat, counts as new again). */
const itemKey = (i: BellItem) => `${i.id}:${i.createdAt}`;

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

/** Stored notification type → the mute setting it follows (src/lib/notification-prefs.ts). */
function notificationPrefType(type: string): NotificationType {
  switch (type) {
    case "order":
    case "booking":
      return "orders";
    case "comment":
      return "comments";
    case "announcement":
      return "announcements";
    case "assigned":
      return "human";
    case "credits":
    case "topup":
    case "support":
    case "team":
    case "human":
      return type;
    default:
      return "human";
  }
}

export function HumanAlertWatcher({
  lang,
  onUnreadChange,
  onUnseenOrdersChange,
  onUnseenBookingsChange,
  onUnrepliedCommentsChange,
  onUnreadAnnouncementsChange,
  onUnseenTopupsChange,
  onAiOrderCreated,
  onAiBookingCreated,
  onBellCountChange,
}: {
  lang: Lang;
  onUnreadChange?: (totalUnread: number) => void;
  onUnseenOrdersChange?: (unseenOrders: number) => void;
  onUnseenBookingsChange?: (unseenBookings: number) => void;
  onUnrepliedCommentsChange?: (unrepliedComments: number) => void;
  onUnreadAnnouncementsChange?: (unreadAnnouncements: number) => void;
  onUnseenTopupsChange?: (unseenTopups: number) => void;
  onAiOrderCreated?: () => void;
  onAiBookingCreated?: () => void;
  /** The bell's unread count, for the sidebar "Notifications" badge. */
  onBellCountChange?: (count: number) => void;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const [humanUnread, setHumanUnread] = useState(0);
  const bellCountRef = useRef(onBellCountChange);
  bellCountRef.current = onBellCountChange;
  const bellLoadedRef = useRef(false);
  useEffect(() => {
    if (bellLoadedRef.current) bellCountRef.current?.(humanUnread);
  }, [humanUnread]);
  const [items, setItems] = useState<BellItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [allowPromptOpen, setAllowPromptOpen] = useState(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [pusherCfg, setPusherCfg] = useState<{ key: string; cluster: string } | null>(null);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  // null = not known yet; false = Pusher not configured / socket down → fall back to slow polling
  const [realtimeLive, setRealtimeLive] = useState<boolean | null>(null);
  const [syncTick, setSyncTick] = useState(0);

  const initializedRef = useRef(false);
  const seenKeysRef = useRef<Set<string>>(new Set());
  const seenAnnouncementIdsRef = useRef<Set<string>>(new Set());
  const triggerAlertRef = useRef<(alert: HumanAlert) => void>(() => undefined);
  const seenItemsRef = useRef<Set<string>>(new Set());
  const realtimeLiveRef = useRef<boolean | null>(null);
  const announceItemRef = useRef<(item: BellItem) => void>(() => undefined);
  const triggerAnnouncementRef = useRef<(a: AnnouncementAlert) => void>(() => undefined);
  const onUnreadChangeRef = useRef(onUnreadChange);
  const onUnseenOrdersChangeRef = useRef(onUnseenOrdersChange);
  const onUnseenBookingsChangeRef = useRef(onUnseenBookingsChange);
  const onUnrepliedCommentsChangeRef = useRef(onUnrepliedCommentsChange);
  const onUnreadAnnouncementsChangeRef = useRef(onUnreadAnnouncementsChange);
  const onUnseenTopupsChangeRef = useRef(onUnseenTopupsChange);
  const onAiOrderCreatedRef = useRef(onAiOrderCreated);
  const onAiBookingCreatedRef = useRef(onAiBookingCreated);

  useEffect(() => {
    onUnreadChangeRef.current = onUnreadChange;
    onUnseenOrdersChangeRef.current = onUnseenOrdersChange;
    onUnseenBookingsChangeRef.current = onUnseenBookingsChange;
    onUnrepliedCommentsChangeRef.current = onUnrepliedCommentsChange;
    onUnreadAnnouncementsChangeRef.current = onUnreadAnnouncementsChange;
    onUnseenTopupsChangeRef.current = onUnseenTopupsChange;
    onAiOrderCreatedRef.current = onAiOrderCreated;
    onAiBookingCreatedRef.current = onAiBookingCreated;
  }, [onUnreadChange, onUnseenOrdersChange, onUnseenBookingsChange, onUnrepliedCommentsChange, onUnreadAnnouncementsChange, onUnseenTopupsChange, onAiOrderCreated, onAiBookingCreated]);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotifPermission(Notification.permission);
    }
  }, []);

  const triggerInAppAlert = useCallback(
    (alert: HumanAlert) => {
      if (seenKeysRef.current.has(alert.eventKey)) return;
      seenKeysRef.current.add(alert.eventKey);

      // A silenced type still toasts, but makes no sound and raises no system notification.
      const muted = isMutedOnClient(alert.kind === "topup" ? "topup" : "human");
      if (!muted) playNotificationChime();
      const targetHref = alert.href ?? (alert.kind === "topup" ? "/dashboard/topup" : `/dashboard/inbox?c=${alert.id}`);
      const isTopup = alert.kind === "topup";
      const isApproved = alert.topupStatus === "APPROVED";
      const title = isTopup
        ? isApproved
          ? bn
            ? `টপ-আপ অ্যাপ্রুভ হয়েছে (+${localDigits(alert.credits ?? 0, lang)} ক্রেডিট)`
            : `Top-up approved (+${alert.credits ?? 0} credits)`
          : bn
            ? "টপ-আপ রিকোয়েস্ট রিজেক্ট হয়েছে"
            : "Top-up request rejected"
        : alert.isHandoff
          ? bn
            ? `AI হ্যান্ডঅফ: ${alert.customerName}`
            : `AI handoff: ${alert.customerName}`
          : bn
            ? `হিউম্যান রিপ্লাই প্রয়োজন: ${alert.customerName}`
            : `Human attention needed: ${alert.customerName}`;
      const body = isTopup
        ? alert.preview
          ? alert.preview.slice(0, 120)
          : isApproved
            ? bn
              ? `${alert.customerName} প্যাকেজটি আপনার ব্যালেন্সে যোগ হয়েছে।`
              : `${alert.customerName} credits have been added to your balance.`
            : bn
              ? `${alert.customerName} রিকোয়েস্টটি রিজেক্ট করা হয়েছে।`
              : `${alert.customerName} request was rejected.`
        : alert.preview
          ? alert.preview.slice(0, 120)
          : bn
            ? "কাস্টমারের নতুন মেসেজ এসেছে বা AI হ্যান্ডঅফ করেছে।"
            : "New message in human takeover or AI handoff.";

      const showToast = isTopup && isApproved ? toast.success : toast.warning;
      showToast(title, {
        description: body,
        duration: 7000,
        action: {
          label: bn ? "দেখুন" : "Open",
          onClick: () => router.push(targetHref),
        },
      });

      if (
        !muted &&
        typeof document !== "undefined" &&
        document.visibilityState !== "visible" &&
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted" &&
        !("serviceWorker" in navigator && vapidPublicKey)
      ) {
        const n = new Notification(title, { body, tag: `${alert.kind ?? "human"}-${alert.id}` });
        n.onclick = () => {
          window.focus();
          router.push(targetHref);
          n.close();
        };
      }

      router.refresh();
    },
    [bn, lang, router, vapidPublicKey],
  );

  useEffect(() => {
    triggerAlertRef.current = triggerInAppAlert;
  }, [triggerInAppAlert]);

  useEffect(() => {
    realtimeLiveRef.current = realtimeLive;
    setLiveEventsConnected(realtimeLive === true);
  }, [realtimeLive]);

  // Polling mode (no live socket): a toast for a new bell row, already filtered to this member's modules.
  useEffect(() => {
    announceItemRef.current = (item: BellItem) => {
      if (!isMutedOnClient(notificationPrefType(item.type))) playNotificationChime();
      const open = item.href ? { label: bn ? "দেখুন" : "Open", onClick: () => router.push(item.href!) } : undefined;
      toast.info(item.title, { description: item.body ?? undefined, duration: 8000, ...(open ? { action: open } : {}) });
      router.refresh();
    };
  }, [bn, router]);

  function loadMore() {
    setLoadingMore(true);
    void fetch(`/api/notifications/human?offset=${items.length}&limit=10`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<HumanPollResponse>) : null))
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

  /** One row (`id`) or all rows read; the server answers with the new count. */
  function markRead(id?: string) {
    setItems((prev) => prev.map((i) => (!id || i.id === id ? { ...i, unread: false } : i)));
    setHumanUnread((c) => (id ? Math.max(0, c - 1) : 0));
    void fetch("/api/notifications/human", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(id ? { id } : {}),
    })
      .then((r) => (r.ok ? (r.json() as Promise<{ bellCount?: number }>) : null))
      .then((d) => {
        if (typeof d?.bellCount === "number") setHumanUnread(d.bellCount);
      })
      .catch(() => undefined)
      // Clicking a row also navigates, which reloads the bell; reload once more after the save so the
      // row can't show as unread again.
      .finally(() => setSyncTick((t) => t + 1));
  }

  const triggerAnnouncementAlert = useCallback(
    (ann: AnnouncementAlert) => {
      if (seenAnnouncementIdsRef.current.has(ann.id)) return;
      seenAnnouncementIdsRef.current.add(ann.id);
      if (!clientHasModule("announcements")) return;
      if (!isMutedOnClient("announcements")) playNotificationChime();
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

  // Sync counts on mount, on route/chat navigation, and on each fallback tick (see below)
  useEffect(() => {
    let active = true;

    async function fetchOnce(): Promise<void> {
      try {
        const res = await fetch("/api/notifications/human", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as HumanPollResponse;
        if (!active) return;
        setMutedNotifications(data.mutedNotifications);
        setQuietHours(data.quietHours);
          setAllowedModules(data.modules);
          setClientRole(data.role);
          setClientUserId(data.userId);

        if (data.workspaceId) setWorkspaceId((prev) => (prev === data.workspaceId ? prev : data.workspaceId!));
        if (data.pusher) {
          setPusherCfg((prev) =>
            prev?.key === data.pusher!.key && prev?.cluster === data.pusher!.cluster ? prev : data.pusher!,
          );
        } else {
          setRealtimeLive(false);
        }
        if (data.vapidPublicKey) {
          setVapidPublicKey((prev) => (prev === data.vapidPublicKey ? prev : data.vapidPublicKey!));
        }

        bellLoadedRef.current = true;
        setHumanUnread(data.bellCount ?? 0);
        setItems(data.items ?? []);
        setHasMore(Boolean(data.hasMore));
        const freshItems = (data.items ?? []).filter((i) => i.unread && !seenItemsRef.current.has(itemKey(i)));
        for (const i of data.items ?? []) seenItemsRef.current.add(itemKey(i));
        onUnreadChangeRef.current?.(data.totalUnread);
        onUnseenOrdersChangeRef.current?.(data.unseenOrders ?? 0);
        onUnseenBookingsChangeRef.current?.(data.unseenBookings ?? 0);
        onUnrepliedCommentsChangeRef.current?.(data.unrepliedComments ?? 0);
        onUnreadAnnouncementsChangeRef.current?.(data.unreadAnnouncements ?? 0);
        onUnseenTopupsChangeRef.current?.(data.unseenTopups ?? 0);

        if (!initializedRef.current) {
          if (data.latestAnnouncement) {
            seenAnnouncementIdsRef.current.add(data.latestAnnouncement.id);
          }
          initializedRef.current = true;
        } else if (!realtimeLiveRef.current) {
          // Without a live socket nothing toasted these yet (with one, the event handlers did).
          if (freshItems.length > 0) announceItemRef.current(freshItems[0]);
          if (data.latestAnnouncement && !seenAnnouncementIdsRef.current.has(data.latestAnnouncement.id)) {
            triggerAnnouncementRef.current(data.latestAnnouncement);
          }
        }
      } catch {
        // Ignore transient network errors
      } finally {
        if (active) setInitialLoading(false);
      }
    }

    void fetchOnce();

    return () => {
      active = false;
    };
  }, [routeKey, syncTick]);

  // Fallback: when Pusher is not configured or its socket is down, re-sync every 30s and whenever
  // the tab becomes visible again, so counts never stay stale until the next navigation.
  useEffect(() => {
    const resync = () => {
      if (document.visibilityState === "visible") setSyncTick((t) => t + 1);
    };
    document.addEventListener("visibilitychange", resync);
    const timer = realtimeLive === false ? window.setInterval(resync, 30_000) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", resync);
      if (timer) window.clearInterval(timer);
    };
  }, [realtimeLive]);

  // Real-time Pusher subscription (private channels, authorized by /api/pusher/auth)
  useEffect(() => {
    if (!workspaceId || !pusherCfg) return;

    const syncCounts = () => {
      void fetch("/api/notifications/human", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<HumanPollResponse>) : null))
        .then((data) => {
          if (!data) return;
          setMutedNotifications(data.mutedNotifications);
          setQuietHours(data.quietHours);
          setAllowedModules(data.modules);
          setClientRole(data.role);
          setClientUserId(data.userId);
          bellLoadedRef.current = true;
          setHumanUnread(data.bellCount ?? 0);
          setItems(data.items ?? []);
          setHasMore(Boolean(data.hasMore));
          // The live event already toasted these: remember them so a later sync doesn't again.
          for (const i of data.items ?? []) seenItemsRef.current.add(itemKey(i));
          onUnseenOrdersChangeRef.current?.(data.unseenOrders ?? 0);
          onUnseenBookingsChangeRef.current?.(data.unseenBookings ?? 0);
          onUnreadChangeRef.current?.(data.totalUnread);
          onUnrepliedCommentsChangeRef.current?.(data.unrepliedComments ?? 0);
          onUnseenTopupsChangeRef.current?.(data.unseenTopups ?? 0);
          onUnreadAnnouncementsChangeRef.current?.(data.unreadAnnouncements ?? 0);
        })
        .catch(() => undefined);
    };

    const offWorkspace = subscribeChannel(pusherCfg, workspaceChannel(workspaceId), {
      "human-alert": (payload: HumanAlert) => {
        syncCounts();
        if (!clientHasModule("inbox")) return;
        triggerAlertRef.current({ ...payload, kind: "human", unread: true });
      },
      "ai-order": (payload: { orderCode?: string; customerName?: string }) => {
        syncCounts();
        if (!clientHasModule("orders")) return;
        onAiOrderCreatedRef.current?.();
        if (!isMutedOnClient("orders")) playNotificationChime();
        toast.success(bn ? `নতুন অর্ডার: ${payload.orderCode ?? ""}` : `New order: ${payload.orderCode ?? ""}`, {
          description: payload.customerName,
          duration: 7000,
          action: { label: bn ? "দেখুন" : "Open", onClick: () => router.push("/dashboard/orders") },
        });
      },
      "ai-booking": (payload: { bookingCode?: string; customerName?: string; serviceTitle?: string }) => {
        syncCounts();
        if (!clientHasModule("bookings")) return;
        onAiBookingCreatedRef.current?.();
        if (!isMutedOnClient("orders")) playNotificationChime();
        toast.success(bn ? `নতুন বুকিং: ${payload.bookingCode ?? ""}` : `New booking: ${payload.bookingCode ?? ""}`, {
          description: [payload.customerName, payload.serviceTitle].filter(Boolean).join(" · "),
          duration: 7000,
          action: { label: bn ? "দেখুন" : "Open", onClick: () => router.push("/dashboard/bookings") },
        });
      },
      "comment-hidden": (payload: { authorName?: string | null; preview?: string; reason?: "ABUSIVE" | "SPAM" }) => {
        syncCounts();
        if (!clientHasModule("comments")) return;
        if (!isMutedOnClient("comments")) playNotificationChime();
        const who = payload.authorName || (bn ? "একজন" : "Someone");
        toast.warning(
          payload.reason === "SPAM"
            ? bn
              ? `স্প্যাম কমেন্ট হাইড করা হয়েছে: ${who}`
              : `Spam comment hidden: ${who}`
            : bn
              ? `খারাপ কমেন্ট হাইড করা হয়েছে: ${who}`
              : `Abusive comment hidden: ${who}`,
          {
            description: payload.preview,
            duration: 8000,
            action: { label: bn ? "দেখুন" : "View", onClick: () => router.push("/dashboard/comments?hidden=1") },
          },
        );
      },
      "topup-reviewed": (payload: {
        requestId: string;
        decision: "APPROVED" | "REJECTED";
        credits: number;
        amountBdt: number;
        packageName: string;
        adminNote?: string | null;
        reviewedAt?: string;
      }) => {
        syncCounts();
        if (!clientHasModule("billing")) return;
        triggerAlertRef.current({
          kind: "topup",
          id: `topup:${payload.requestId}`,
          href: "/dashboard/topup/history",
          customerName: payload.packageName,
          unread: true,
          unreadCount: 1,
          topupStatus: payload.decision,
          credits: payload.credits,
          amountBdt: payload.amountBdt,
          adminNote: payload.adminNote ?? null,
          preview: payload.adminNote ?? "",
          eventKey: `topup:${payload.requestId}:${payload.decision}`,
          lastMessageAt: payload.reviewedAt ?? new Date().toISOString(),
        });
      },
      "chat-assigned": (payload: { conversationId: string; assigneeId: string; customerName?: string; byName?: string }) => {
        syncCounts();
        if (payload.assigneeId !== clientUserId() || !clientHasModule("inbox")) return;
        if (!isMutedOnClient("human")) playNotificationChime();
        toast.info(
          bn ? `${payload.byName ?? ""} আপনাকে একটি চ্যাট দিয়েছেন` : `${payload.byName ?? "Someone"} assigned you a chat`,
          {
            description: payload.customerName,
            duration: 8000,
            action: { label: bn ? "খুলুন" : "Open", onClick: () => router.push(`/dashboard/inbox?c=${payload.conversationId}`) },
          },
        );
      },
      // Teammate typing: handed to the open chat (TypingIndicator) through a window event.
      "agent-typing": (payload: { conversationId: string; userId: string; name: string }) => {
        if (payload.userId === clientUserId()) return;
        window.dispatchEvent(new CustomEvent("oc-agent-typing", { detail: payload }));
      },
      "team-joined": (payload: { memberName?: string }) => {
        syncCounts();
        if (!clientIsOwner()) return;
        if (!isMutedOnClient("team")) playNotificationChime();
        toast.success(
          bn ? `${payload.memberName ?? "নতুন মেম্বার"} টিমে যোগ দিয়েছেন` : `${payload.memberName ?? "A new member"} joined your team`,
          {
            duration: 8000,
            action: { label: bn ? "টিম" : "Team", onClick: () => router.push("/dashboard/team") },
          },
        );
        router.refresh();
      },
      "comment-unreplied": syncCounts,
      // Open inbox / comments pages re-render on these (LiveRefresh).
      "inbox-changed": (payload: { conversationId?: string }) => emitLiveEvent("inbox-changed", payload),
      "comments-changed": () => emitLiveEvent("comments-changed", {}),
      // The support chat widget shows the reply itself; the bell just refreshes.
      "support-reply": syncCounts,
      "credits-low": (payload: { balance: number | null; exhausted: boolean; dailyLimit?: number }) => {
        syncCounts();
        if (payload.dailyLimit != null) {
          if (!clientHasModule("settings")) return;
          if (!isMutedOnClient("credits")) playNotificationChime();
          toast.warning(bn ? "আজকের ক্রেডিট সীমা শেষ — AI থেমে আছে" : "Today's credit limit reached — AI paused", {
            description: bn
              ? `আজ ${localDigits(payload.dailyLimit, lang)} ক্রেডিটের সীমা পূর্ণ। রাত ১২টার পর AI আবার চালু হবে।`
              : `The ${payload.dailyLimit}-credit daily limit is used up. The AI restarts at midnight.`,
            duration: 12000,
            action: { label: bn ? "সীমা বদলান" : "Change limit", onClick: () => router.push("/dashboard/settings?tab=ai") },
          });
          return;
        }
        if (!clientHasModule("billing")) {
          router.refresh();
          return;
        }
        if (!isMutedOnClient("credits")) playNotificationChime();
        const title = payload.exhausted
          ? bn
            ? "ক্রেডিট শেষ — AI রিপ্লাই বন্ধ হয়ে গেছে"
            : "Credits used up — AI replies have stopped"
          : bn
            ? `ক্রেডিট কম: আর ${localDigits(payload.balance ?? 0, lang)}টি বাকি`
            : `Low credits: ${payload.balance} left`;
        toast.warning(title, {
          description: bn
            ? "ক্রেডিট শেষ হলে Messenger/Instagram কাস্টমাররা AI উত্তর পাবেন না।"
            : "Without credits, Messenger/Instagram customers get no AI reply.",
          duration: 12000,
          action: { label: bn ? "টপ-আপ" : "Top up", onClick: () => router.push("/dashboard/topup") },
        });
        router.refresh();
      },
      // A private channel that fails authorization never delivers events: poll instead.
      "pusher:subscription_error": () => setRealtimeLive(false),
    });

    const offAnnouncements = subscribeChannel(pusherCfg, ANNOUNCEMENTS_CHANNEL, {
      announcement: (payload: AnnouncementAlert) => {
        syncCounts();
        triggerAnnouncementRef.current(payload);
      },
    });

    let wasLive: boolean | null = null;
    const offConnection = watchConnection(pusherCfg, (live) => {
      setRealtimeLive(live);
      // Catch up on anything missed while the socket was down.
      if (live && wasLive === false) setSyncTick((t) => t + 1);
      wasLive = live;
    });

    return () => {
      offWorkspace();
      offAnnouncements();
      offConnection();
    };
  }, [workspaceId, pusherCfg, bn, lang, router]);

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
            <span className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-gradient-to-r from-[#ff4f8b] to-[#ff7a45] px-1 text-center text-[10px] font-bold leading-[18px] text-white ring-2 ring-[#06070b] [html.light_&]:ring-white">
              {localDigits(humanUnread > 99 ? "99+" : humanUnread, lang)}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[22rem] max-w-[calc(100vw-1rem)] p-1.5">
        <NotificationMenuList
          lang={lang}
          items={items}
          unreadCount={humanUnread}
          loading={initialLoading}
          loadingMore={loadingMore}
          hasMore={hasMore}
          onLoadMore={loadMore}
          onOpen={(item) => {
            if (item.unread) markRead(item.id);
          }}
          onMarkAll={() => markRead()}
          allHref="/dashboard/notifications"
          extraTop={
            notifPermission !== "unsupported" && notifPermission !== "granted" ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    void enableNotifications();
                  }}
                  className="gap-2 text-amber-200 focus:text-amber-100"
                >
                  <BellPlus className="h-4 w-4 shrink-0" />
                  <span className="text-xs font-medium">{bn ? "সিস্টেম পুশ ও সাউন্ড চালু করুন" : "Enable system push & sound"}</span>
                </DropdownMenuItem>
              </>
            ) : null
          }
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
