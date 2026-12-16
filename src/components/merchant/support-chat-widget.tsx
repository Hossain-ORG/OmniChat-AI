"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { subscribeChannel, watchConnection } from "@/lib/pusher-client";
import { workspaceChannel } from "@/lib/realtime-channels";
import { Bot, Headset, Loader2, MessageCircle, Send, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { isMutedOnClient } from "@/lib/notification-mute-client";
import type { Lang } from "@/lib/i18n";
import { localDigits } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { FormattedMessage } from "@/components/shared/formatted-message";

interface SupportMsg {
  id: string;
  role: "USER" | "AI" | "ADMIN" | "SYSTEM";
  content: string;
  createdAt: string;
}

function playSupportChime() {
  if (typeof window === "undefined") return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(987.77, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
    setTimeout(() => void ctx.close().catch(() => undefined), 400);
  } catch {
    // ignore autoplay restriction
  }
}

export function SupportChatWidget({ lang = "en" }: { lang?: Lang }) {
  const bn = lang === "bn";
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [needsAdmin, setNeedsAdmin] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [messages, setMessages] = useState<SupportMsg[]>([]);
  const [draft, setDraft] = useState("");
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [pusherCfg, setPusherCfg] = useState<{ key: string; cluster: string } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const openRef = useRef(false);
  const hasLoadedRef = useRef(false);
  const sendingRef = useRef(false);
  const seenReplyIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const notifyIncoming = useCallback(
    (incoming: SupportMsg[]) => {
      if (!initializedRef.current) {
        for (const m of incoming) seenReplyIdsRef.current.add(m.id);
        initializedRef.current = true;
        return;
      }

      const freshReplies = incoming.filter(
        (m) => (m.role === "ADMIN" || m.role === "AI") && !seenReplyIdsRef.current.has(m.id),
      );
      for (const m of incoming) seenReplyIdsRef.current.add(m.id);

      if (freshReplies.length > 0 && !openRef.current) {
        const latest = freshReplies[freshReplies.length - 1];
        const senderLabel =
          latest.role === "ADMIN"
            ? bn
              ? "সুপার অ্যাডমিন থেকে নতুন মেসেজ"
              : "New message from Super Admin"
            : bn
              ? "সাপোর্ট AI থেকে উত্তর এসেছে"
              : "Reply from Support AI";
        const preview = latest.content.replace(/[*_`]/g, "").slice(0, 90);

        const muted = isMutedOnClient("support");
        if (!muted) playSupportChime();
        toast.info(senderLabel, {
          description: preview,
          action: {
            label: bn ? "দেখুন" : "View",
            onClick: () => setOpen(true),
          },
        });

        if (
          !muted &&
          typeof Notification !== "undefined" &&
          Notification.permission === "granted" &&
          document.visibilityState !== "visible"
        ) {
          try {
            const notif = new Notification(senderLabel, { body: preview });
            notif.onclick = () => {
              window.focus();
              setOpen(true);
              notif.close();
            };
          } catch {
            // ignore notification errors
          }
        }
      }
    },
    [bn],
  );

  const loadMessages = useCallback(async (showSpinner = false, markRead = false) => {
    if (sendingRef.current) return;
    if (showSpinner) setLoading(true);
    try {
      const res = await fetch(`/api/support${markRead ? "?markRead=1" : ""}`, { cache: "no-store" });
      if (!res.ok || sendingRef.current) return;
      const data = (await res.json()) as {
        workspaceId?: string;
        pusher?: { key: string; cluster: string } | null;
        needsAdmin: boolean;
        unreadByUser?: number;
        messages: SupportMsg[];
      };
      hasLoadedRef.current = true;
      if (data.workspaceId) setWorkspaceId(data.workspaceId);
      if (data.pusher !== undefined) setPusherCfg(data.pusher);
      setNeedsAdmin(data.needsAdmin);
      setMessages(data.messages);
      notifyIncoming(data.messages);
      if (!openRef.current) {
        setUnreadCount(data.unreadByUser ?? 0);
      } else {
        setUnreadCount(0);
      }
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, [notifyIncoming]);

  // Load initial state once, and mark read when opened (NO polling intervals!)
  useEffect(() => {
    if (open) {
      setUnreadCount(0);
      void loadMessages(!hasLoadedRef.current, true);
    } else if (!hasLoadedRef.current) {
      void loadMessages(false, false);
    }
  }, [open, loadMessages]);

  // Real-time WebSocket updates via Pusher when Super Admin replies
  useEffect(() => {
    if (!workspaceId || !pusherCfg) return;
    const off = subscribeChannel(pusherCfg, workspaceChannel(workspaceId), {
      "support-reply": () => {
        void loadMessages(false, openRef.current);
      },
    });
    // After the socket comes back, reload once so replies sent while offline are not missed.
    let wasLive = true;
    const offConnection = watchConnection(pusherCfg, (live) => {
      if (live && !wasLive) void loadMessages(false, openRef.current);
      wasLive = live;
    });
    return () => {
      off();
      offConnection();
    };
  }, [workspaceId, pusherCfg, loadMessages]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el && open) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, sending, open]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;

    const tempId = `temp-${Date.now()}`;
    sendingRef.current = true;
    setMessages((prev) => [
      ...prev,
      { id: tempId, role: "USER", content: text, createdAt: new Date().toISOString() },
    ]);
    setDraft("");
    setSending(true);

    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setDraft(text);
        toast.error(
          res.status === 429
            ? bn
              ? "অনেক বেশি মেসেজ পাঠানো হয়েছে। একটু পরে আবার চেষ্টা করুন।"
              : "Too many messages. Please wait a little and try again."
            : bn
              ? "মেসেজ পাঠানো যায়নি। আবার চেষ্টা করুন।"
              : "Message could not be sent. Please try again.",
        );
        return;
      }
      const data = (await res.json()) as { needsAdmin: boolean; unreadByUser?: number; messages: SupportMsg[] };
      setNeedsAdmin(data.needsAdmin);
      setMessages(data.messages);
      if (openRef.current) {
        for (const m of data.messages) seenReplyIdsRef.current.add(m.id);
        setUnreadCount(0);
        void fetch("/api/support?markRead=1", { cache: "no-store" });
      } else {
        notifyIncoming(data.messages);
        setUnreadCount(data.unreadByUser ?? 1);
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  return (
    <div className="fixed bottom-3 right-3 z-40 sm:bottom-5 sm:right-5">
      {open && (
        <div className="mb-3 flex h-[480px] max-h-[calc(100dvh-5.5rem)] w-[360px] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b0e18] shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/[0.08] bg-gradient-to-r from-[#0a7cff]/20 to-[#0b35c8]/20 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#0a7cff] to-[#0b35c8] text-white shadow">
                {needsAdmin ? <Headset className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
              </span>
              <div>
                <p className="text-sm font-semibold text-white">
                  {bn ? "সাপোর্ট চ্যাট" : "Support Chat"}
                </p>
                <p className="text-[11px] text-slate-300">
                  {needsAdmin
                    ? bn
                      ? "অ্যাডমিন যুক্ত হয়েছেন"
                      : "Handed over to Admin"
                    : bn
                      ? "AI অ্যাসিস্ট্যান্ট · তাৎক্ষণিক উত্তর"
                      : "AI Assistant · Instant reply"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={bn ? "বন্ধ করুন" : "Close"}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div ref={scrollRef} className="scrollbar-thin flex-1 space-y-3 overflow-y-auto bg-[#070910] p-3.5">
            {loading && messages.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {bn ? "লোড হচ্ছে…" : "Loading…"}
              </div>
            ) : messages.length === 0 ? (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5 text-xs leading-relaxed text-slate-300">
                {bn
                  ? "আসসালামু আলাইকুম! 👋 সিস্টেম সম্পর্কে কিছু বুঝতে অসুবিধা হলে বা কোনো কিছু জানতে চাইলে নিঃসংকোচে এখানে জিজ্ঞাসা করতে পারেন। আমি সাহায্য করতে সবসময় প্রস্তুত!"
                  : "Assalamu Alaikum! 👋 Feel free to ask anything if you need help understanding the system or have any questions. I'm always here to help!"}
              </div>
            ) : (
              messages.map((m) => {
                if (m.role === "SYSTEM") {
                  return (
                    <div key={m.id} className="flex justify-center">
                      <span className="rounded-full bg-white/[0.05] px-3 py-1 text-[10px] text-slate-400">
                        {m.content}
                      </span>
                    </div>
                  );
                }
                const isUser = m.role === "USER";
                return (
                  <div key={m.id} className={cn("flex flex-col gap-1", isUser ? "items-end" : "items-start")}>
                    <div
                      className={cn(
                        "max-w-[84%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed",
                        isUser
                          ? "rounded-br-sm bg-gradient-to-r from-[#1f5bff] to-[#4f80ff] text-white"
                          : m.role === "ADMIN"
                            ? "rounded-bl-sm border border-emerald-500/30 bg-emerald-500/15 text-emerald-50"
                            : "rounded-bl-sm border border-white/[0.08] bg-white/[0.05] text-slate-100",
                      )}
                    >
                      <FormattedMessage content={m.content} />
                    </div>
                    <span className="px-1 text-[10px] text-slate-500">
                      {isUser
                        ? bn
                          ? "আপনি"
                          : "You"
                        : m.role === "ADMIN"
                          ? bn
                            ? "সুপার অ্যাডমিন"
                            : "Super Admin"
                          : bn
                            ? "AI অ্যাসিস্ট্যান্ট"
                            : "AI Assistant"}
                      {" · "}
                      {new Date(m.createdAt).toLocaleString(bn ? "bn-BD" : "en-US", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                );
              })
            )}
            {sending && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm border border-white/[0.08] bg-white/[0.05] px-3 py-2 text-xs text-slate-300">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>{bn ? "উত্তর লিখছে…" : "Replying…"}</span>
                </div>
              </div>
            )}
          </div>

          <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-white/[0.08] bg-[#0b0e18] p-2.5">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={bn ? "আপনার প্রশ্ন লিখুন…" : "Ask a question…"}
              className="flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#7db4ff] focus:outline-none"
            />
            <Button type="submit" size="icon" className="h-9 w-9 shrink-0 rounded-xl" disabled={sending || !draft.trim()}>
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={bn ? "সাপোর্ট চ্যাট খুলুন" : "Open support chat"}
        className="relative ml-auto flex h-12 w-12 items-center justify-center rounded-full sm:h-16 sm:w-16 bg-gradient-to-br from-[#0a7cff] to-[#0b35c8] text-white shadow-[0_12px_32px_rgba(10,124,255,0.5)] transition-transform hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {open ? <X className="h-5 w-5 sm:h-6 sm:w-6" /> : <MessageCircle className="h-6 w-6 sm:h-7 sm:w-7" />}
        {!open && unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] sm:right-0 sm:top-0 sm:h-6 sm:min-w-[24px] items-center justify-center rounded-full bg-gradient-to-r from-[#ff4f8b] to-[#ff7a45] px-1.5 text-[11px] font-bold leading-none text-white shadow-md ring-2 ring-[#07080d] [html.light_&]:ring-white">
            {localDigits(unreadCount > 99 ? "99+" : unreadCount, lang)}
          </span>
        )}
      </button>
    </div>
  );
}
