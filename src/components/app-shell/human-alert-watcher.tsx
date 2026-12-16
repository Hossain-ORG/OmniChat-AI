"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { subscribeChannel, watchConnection } from "@/lib/pusher-client";
import { ANNOUNCEMENTS_CHANNEL, workspaceChannel } from "@/lib/realtime-channels";
import { Bell, BellPlus, CheckCheck, CheckCircle2, Loader2, MessageSquareWarning, XCircle } from "lucide-react";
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
import { clientHasModule, clientIsOwner, clientUserId, isMutedOnClient, setAllowedModules, setClientRole, setClientUserId, setMutedNotifications } from "@/lib/notification-mute-client";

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
  onUnseenTopupsChange,
  onAiOrderCreated,
  onAiBookingCreated,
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
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const [humanUnread, setHumanUnread] = useState(0);
  const [alerts, setAlerts] = useState<HumanAlert[]>([]);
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

        setHumanUnread(data.bellCount ?? (data.humanUnreadCount + (data.unseenTopups ?? 0)));
        setAlerts(data.alerts);
        setHasMore(Boolean(data.hasMore));
        onUnreadChangeRef.current?.(data.totalUnread);
        onUnseenOrdersChangeRef.current?.(data.unseenOrders ?? 0);
        onUnseenBookingsChangeRef.current?.(data.unseenBookings ?? 0);
        onUnrepliedCommentsChangeRef.current?.(data.unrepliedComments ?? 0);
        onUnreadAnnouncementsChangeRef.current?.(data.unreadAnnouncements ?? 0);
        onUnseenTopupsChangeRef.current?.(data.unseenTopups ?? 0);

        if (!initializedRef.current) {
          for (const alert of data.alerts) {
            seenKeysRef.current.add(alert.eventKey);
          }
          if (data.latestAnnouncement) {
            seenAnnouncementIdsRef.current.add(data.latestAnnouncement.id);
          }
          initializedRef.current = true;
        } else {
          const freshAlerts = data.alerts.filter((a) => a.unread !== false && !seenKeysRef.current.has(a.eventKey));
          if (freshAlerts.length > 0) {
            triggerAlertRef.current(freshAlerts[0]);
            for (const a of data.alerts) seenKeysRef.current.add(a.eventKey);
          }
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
          setAllowedModules(data.modules);
          setClientRole(data.role);
          setClientUserId(data.userId);
          setHumanUnread(data.bellCount ?? (data.humanUnreadCount + (data.unseenTopups ?? 0)));
          setAlerts(data.alerts);
          setHasMore(Boolean(data.hasMore));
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
          href: "/dashboard/topup",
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
      "credits-low": (payload: { balance: number; exhausted: boolean }) => {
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
            ? `ক্রেডিট কম: আর ${localDigits(payload.balance, lang)}টি বাকি`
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
          {humanUnread > 0 && (
            <button
              type="button"
              onClick={async () => {
                setHumanUnread(0);
                setAlerts((prev) => prev.map((a) => ({ ...a, unread: false, unreadCount: 0 })));
                onUnreadChangeRef.current?.(0);
                onUnseenTopupsChangeRef.current?.(0);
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
        {initialLoading && alerts.length === 0 ? (
          <div className="flex items-center justify-center px-3 py-6 text-xs text-muted-foreground">
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            {bn ? "লোড হচ্ছে..." : "Loading..."}
          </div>
        ) : alerts.length === 0 ? (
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
                void fetch(`/api/notifications/human?offset=${alerts.length}&limit=8`, { cache: "no-store" })
                  .then((r) => (r.ok ? (r.json() as Promise<HumanPollResponse>) : null))
                  .then((data) => {
                    if (!data) return;
                    setAlerts((prev) => {
                      const existingIds = new Set(prev.map((p) => p.id));
                      return [...prev, ...data.alerts.filter((a) => !existingIds.has(a.id))];
                    });
                    setHasMore(Boolean(data.hasMore));
                  })
                  .catch(() => undefined)
                  .finally(() => setLoadingMore(false));
              }
            }}
          >
            {alerts.map((alert) => {
              const isUnread = alert.unread !== false;
              const isTopup = alert.kind === "topup";
              const isApproved = alert.topupStatus === "APPROVED";
              const targetHref = alert.href ?? (isTopup ? "/dashboard/topup" : `/dashboard/inbox?c=${alert.id}`);

              return (
                <DropdownMenuItem
                  key={alert.id}
                  onSelect={() => router.push(targetHref)}
                  className={`flex cursor-pointer flex-col items-start gap-1 py-2.5 ${isUnread ? "bg-white/[0.03]" : "opacity-70"}`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 truncate font-medium text-white">
                      {isTopup ? (
                        isApproved ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                        )
                      ) : (
                        <MessageSquareWarning className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                      )}
                      <span className="truncate">
                        {isTopup
                          ? isApproved
                            ? bn
                              ? `টপ-আপ অ্যাপ্রুভ: +${localDigits(alert.credits ?? 0, lang)}`
                              : `Top-up approved: +${alert.credits ?? 0}`
                            : bn
                              ? `টপ-আপ রিজেক্ট: ${alert.customerName}`
                              : `Top-up rejected: ${alert.customerName}`
                          : alert.customerName}
                      </span>
                    </span>
                    {isTopup ? (
                      <Badge variant={isApproved ? "success" : "destructive"} className="shrink-0 text-[10px]">
                        {isApproved ? (bn ? "অ্যাপ্রুভড" : "Approved") : bn ? "রিজেক্টেড" : "Rejected"}
                      </Badge>
                    ) : isUnread ? (
                      <Badge variant="warning" className="shrink-0 text-[10px]">
                        {alert.isHandoff
                          ? bn
                            ? "হ্যান্ডঅফ"
                            : "Handoff"
                          : bn
                            ? `${localDigits(alert.unreadCount ?? 1, lang)} নতুন`
                            : `${alert.unreadCount ?? 1} new`}
                      </Badge>
                    ) : (
                      <span className="shrink-0 text-[10px] text-muted-foreground">{bn ? "পঠিত" : "Read"}</span>
                    )}
                  </div>
                  {isTopup ? (
                    <p className="line-clamp-2 w-full text-xs text-muted-foreground">
                      {alert.preview
                        ? alert.preview
                        : isApproved
                          ? bn
                            ? `${alert.customerName} (${localDigits(alert.amountBdt ?? 0, lang)}৳) যোগ হয়েছে`
                            : `${alert.customerName} (${alert.amountBdt ?? 0} BDT) added`
                          : bn
                            ? `${alert.customerName} (${localDigits(alert.amountBdt ?? 0, lang)}৳) বাতিল হয়েছে`
                            : `${alert.customerName} (${alert.amountBdt ?? 0} BDT) rejected`}
                    </p>
                  ) : (
                    alert.preview && <p className="line-clamp-2 w-full text-xs text-muted-foreground">{alert.preview}</p>
                  )}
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
