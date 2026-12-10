"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { AlertCircle, Loader2, X } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import type { SentThreadMessage } from "@/server/actions/inbox";

export interface OptimisticMessage {
  tempId: string;
  text: string;
  imageUrls: string[];
  audioUrls: string[];
  status: "sending" | "failed";
  error?: string;
}

interface OptimisticCtx {
  pending: OptimisticMessage[];
  confirmed: SentThreadMessage[];
  addPending: (msg: Omit<OptimisticMessage, "status">) => void;
  resolvePending: (tempId: string, sent?: SentThreadMessage) => void;
  markFailed: (tempId: string, error: string) => void;
  removePending: (tempId: string) => void;
}

const Ctx = createContext<OptimisticCtx | null>(null);

export function InboxOptimisticProvider({
  conversationId,
  children,
}: {
  conversationId: string;
  serverCount?: number;
  children: ReactNode;
}) {
  const [pending, setPending] = useState<OptimisticMessage[]>([]);
  const [confirmed, setConfirmed] = useState<SentThreadMessage[]>([]);

  useEffect(() => {
    setPending([]);
    setConfirmed([]);
  }, [conversationId]);

  function addPending(msg: Omit<OptimisticMessage, "status">) {
    setPending((prev) => [...prev, { ...msg, status: "sending" }]);
  }

  function resolvePending(tempId: string, sent?: SentThreadMessage) {
    setPending((prev) => prev.filter((m) => m.tempId !== tempId));
    if (sent) {
      setConfirmed((prev) => (prev.some((c) => c.id === sent.id) ? prev : [...prev, sent]));
    }
  }

  function markFailed(tempId: string, error: string) {
    setPending((prev) => prev.map((m) => (m.tempId === tempId ? { ...m, status: "failed", error } : m)));
  }

  function removePending(tempId: string) {
    setPending((prev) => prev.filter((m) => m.tempId !== tempId));
  }

  return (
    <Ctx.Provider value={{ pending, confirmed, addPending, resolvePending, markFailed, removePending }}>
      {children}
    </Ctx.Provider>
  );
}

export function useInboxOptimistic() {
  return useContext(Ctx);
}

export function OptimisticMessageList({ lang = "en" }: { lang?: Lang }) {
  const ctx = useInboxOptimistic();
  const bn = lang === "bn";
  if (!ctx || ctx.pending.length === 0) return null;

  return (
    <>
      {ctx.pending.map((m) => {
        const failed = m.status === "failed";
        return (
          <div key={m.tempId} className="flex flex-col items-end gap-1">
            <div
              className={cn(
                "max-w-[78%] rounded-2xl rounded-br-md p-3 text-sm text-white shadow-soft transition-opacity",
                failed
                  ? "border border-red-400/50 bg-red-950/70"
                  : "bg-emerald-600/80 opacity-85",
              )}
            >
              {m.imageUrls.length > 0 && (
                <div className={cn("grid gap-2", m.imageUrls.length > 1 ? "grid-cols-2" : "grid-cols-1", m.text && "mb-2")}>
                  {m.imageUrls.map((url, idx) => (
                    <div key={`${m.tempId}-img-${idx}`} className="overflow-hidden rounded-xl border border-white/10">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" className="h-full max-h-60 w-full object-cover" />
                    </div>
                  ))}
                </div>
              )}
              {m.audioUrls.length > 0 && (
                <div className="mb-2 space-y-1.5">
                  {m.audioUrls.map((url, idx) => (
                    <audio key={`${m.tempId}-audio-${idx}`} controls preload="metadata" src={url} className="h-8 w-full min-w-[220px] max-w-[260px]" />
                  ))}
                </div>
              )}
              {m.text && <p className="whitespace-pre-wrap">{m.text}</p>}
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-white/80">
                {failed ? (
                  <span className="inline-flex items-center gap-1 text-red-200">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{bn ? "পাঠানো যায়নি" : "Failed to send"}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>{bn ? "পাঠানো হচ্ছে…" : "Sending…"}</span>
                  </span>
                )}
                {failed && (
                  <button
                    type="button"
                    onClick={() => ctx.removePending(m.tempId)}
                    className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] text-red-200 hover:bg-red-500/20"
                    title={bn ? "মুছুন" : "Dismiss"}
                  >
                    <X className="h-3 w-3" />
                    {bn ? "মুছুন" : "Dismiss"}
                  </button>
                )}
              </div>
            </div>
            {failed && m.error && (
              <p className="max-w-[78%] text-right text-[11px] text-red-400">{m.error}</p>
            )}
          </div>
        );
      })}
    </>
  );
}
