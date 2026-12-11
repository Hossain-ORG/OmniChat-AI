"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Pusher from "pusher-js";
import { Bell, Clock, Headset } from "lucide-react";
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
import { formatMoney, formatNumber } from "@/lib/utils";

interface AdminTopupAlert {
  id: string;
  workspaceName: string;
  requesterName: string;
  packageName: string;
  amountBdt: number;
  credits: number;
  transactionId: string;
  createdAt: string;
}

interface AdminSupportAlert {
  id: string;
  workspaceName: string;
  userName: string;
  reason: string;
  unreadByAdmin: number;
  lastMessageAt: string;
}

interface AdminNotificationsResponse {
  pusher?: { key: string; cluster: string } | null;
  pendingTopups: number;
  pendingSupport: number;
  alerts: AdminTopupAlert[];
  supportAlerts: AdminSupportAlert[];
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

  const [pendingCount, setPendingCount] = useState(0);
  const [supportCount, setSupportCount] = useState(0);
  const [alerts, setAlerts] = useState<AdminTopupAlert[]>([]);
  const [supportAlerts, setSupportAlerts] = useState<AdminSupportAlert[]>([]);
  const [pusherCfg, setPusherCfg] = useState<{ key: string; cluster: string } | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const seenSupportRef = useRef<Map<string, string>>(new Map());
  const initializedRef = useRef(false);

  const poll = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as AdminNotificationsResponse;

      if (data.pusher !== undefined) setPusherCfg(data.pusher);
      setPendingCount(data.pendingTopups);
      setSupportCount(data.pendingSupport ?? 0);
      setAlerts(data.alerts);
      setSupportAlerts(data.supportAlerts ?? []);
      onPendingTopupsChange?.(data.pendingTopups);
      onPendingSupportChange?.(data.pendingSupport ?? 0);

      if (!initializedRef.current) {
        for (const a of data.alerts) seenIdsRef.current.add(a.id);
        for (const s of data.supportAlerts ?? []) seenSupportRef.current.set(s.id, s.lastMessageAt);
        initializedRef.current = true;
        return;
      }

      const freshTopups = data.alerts.filter((a) => !seenIdsRef.current.has(a.id));
      const freshSupport = (data.supportAlerts ?? []).filter(
        (s) => seenSupportRef.current.get(s.id) !== s.lastMessageAt,
      );

      if (freshTopups.length > 0 || freshSupport.length > 0) {
        for (const a of freshTopups) seenIdsRef.current.add(a.id);
        for (const s of freshSupport) seenSupportRef.current.set(s.id, s.lastMessageAt);
        playNotificationChime();

        if (freshTopups.length > 0) {
          const latest = freshTopups[0];
          toast.info(
            bn
              ? `নতুন টপ-আপ রিকোয়েস্ট: ${latest.workspaceName} (${money(latest.amountBdt)})`
              : `New top-up request: ${latest.workspaceName} (${money(latest.amountBdt)})`,
            {
              description: `TrxID: ${latest.transactionId} · +${n(latest.credits)} ${bn ? "ক্রেডিট" : "credits"}`,
              action: {
                label: bn ? "দেখুন" : "Review",
                onClick: () => router.push("/admin/topups"),
              },
            },
          );
        }

        if (freshSupport.length > 0) {
          const latestSup = freshSupport[0];
          toast.info(
            bn
              ? `সাপোর্ট হ্যান্ডওভার: ${latestSup.workspaceName}`
              : `Support handover: ${latestSup.workspaceName}`,
            {
              description: latestSup.reason,
              action: {
                label: bn ? "চ্যাট দেখুন" : "Open chat",
                onClick: () => router.push(`/admin/support?t=${latestSup.id}`),
              },
            },
          );
        }
        router.refresh();
      }
    } catch {
      // ignore transient network errors
    }
  }, [bn, onPendingSupportChange, onPendingTopupsChange, router]);

  useEffect(() => {
    void poll();
  }, [poll]);

  useEffect(() => {
    if (pusherCfg) {
      const pusher = new Pusher(pusherCfg.key, { cluster: pusherCfg.cluster });
      const channel = pusher.subscribe("admin-alerts");
      channel.bind("alert", () => {
        void poll();
      });
      return () => {
        channel.unbind_all();
        pusher.unsubscribe("admin-alerts");
        pusher.disconnect();
      };
    }

    // Fallback polling ONLY when Pusher is not configured
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void poll();
      }
    }, 15000);
    return () => {
      clearInterval(timer);
    };
  }, [pusherCfg, poll]);

  const totalBell = pendingCount + supportCount;

  return (
    <DropdownMenu>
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
        <DropdownMenuLabel className="flex items-center justify-between px-2 py-1.5 text-xs">
          <span>{bn ? "অ্যাডমিন নোটিফিকেশন" : "Admin notifications"}</span>
          {totalBell > 0 && (
            <Badge variant="warning" className="text-[10px]">
              {n(totalBell)}
            </Badge>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {alerts.length === 0 && supportAlerts.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-muted-foreground">
            {bn ? "নতুন কোনো নোটিফিকেশন নেই" : "No pending notifications"}
          </div>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            {supportAlerts.map((s) => (
              <DropdownMenuItem key={`sup-${s.id}`} asChild className="cursor-pointer rounded-lg p-2.5">
                <Link href={`/admin/support?t=${s.id}`} className="flex flex-col items-start gap-1">
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 truncate text-xs font-semibold text-white">
                      <Headset className="h-3.5 w-3.5 text-amber-400" />
                      {s.workspaceName}
                    </span>
                    <Badge variant="warning" className="text-[10px]">
                      {bn ? "সাপোর্ট" : "Support"}
                    </Badge>
                  </div>
                  <p className="w-full truncate text-[11px] text-slate-400">{s.reason}</p>
                </Link>
              </DropdownMenuItem>
            ))}
            {alerts.map((a) => (
              <DropdownMenuItem key={`top-${a.id}`} asChild className="cursor-pointer rounded-lg p-2.5">
                <Link href="/admin/topups" className="flex flex-col items-start gap-1">
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-white">{a.workspaceName}</span>
                    <span className="shrink-0 text-xs font-semibold text-emerald-400 tabular-nums">{money(a.amountBdt)}</span>
                  </div>
                  <div className="flex w-full items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1 font-mono text-pink-300">
                      <Clock className="h-3 w-3" /> {a.transactionId}
                    </span>
                    <span className="tabular-nums">
                      +{n(a.credits)} {bn ? "ক্রেডিট" : "credits"}
                    </span>
                  </div>
                </Link>
              </DropdownMenuItem>
            ))}
          </div>
        )}
        <DropdownMenuSeparator />
        <div className="grid grid-cols-2 gap-1">
          <DropdownMenuItem asChild className="justify-center text-xs font-medium text-[#7db4ff]">
            <Link href="/admin/topups">{bn ? "টপ-আপ দেখুন" : "Top-ups"}</Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className="justify-center text-xs font-medium text-amber-300">
            <Link href="/admin/support">{bn ? "সাপোর্ট চ্যাট" : "Support chats"}</Link>
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
