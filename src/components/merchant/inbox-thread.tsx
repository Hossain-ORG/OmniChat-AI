"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ExternalLink, FileText, Loader2, Package } from "lucide-react";
import type { MessageRole } from "@prisma/client";
import type { MetaProductCard } from "@/lib/meta";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ImageLightbox } from "@/components/merchant/image-lightbox";
import { OptimisticMessageList, useInboxOptimistic } from "@/components/merchant/inbox-optimistic-context";

export interface ThreadMessageItem {
  id: string;
  role: MessageRole;
  content: string;
  metadata: unknown;
  createdAt: string;
  createdAtText: string;
  /** Team member who sent this AGENT reply, when it was someone other than the viewer. */
  actorName?: string | null;
}

export function InboxThread({
  conversationId,
  initialMessages,
  initialHasMore,
  lang = "en",
}: {
  conversationId: string;
  initialMessages: ThreadMessageItem[];
  initialHasMore: boolean;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const opt = useInboxOptimistic();
  const pendingLen = opt?.pending.length ?? 0;
  const confirmed = opt?.confirmed;

  const [messages, setMessages] = useState<ThreadMessageItem[]>(initialMessages);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const restoreScrollRef = useRef<{ prevHeight: number; prevTop: number } | null>(null);
  const stickToBottomRef = useRef(true);
  const prevConvRef = useRef(conversationId);

  // Reset when switching conversations
  useEffect(() => {
    if (prevConvRef.current !== conversationId) {
      prevConvRef.current = conversationId;
      stickToBottomRef.current = true;
      setMessages(initialMessages);
      setHasMore(initialHasMore);
      return;
    }

    // Merge newly arrived messages from server refresh without losing loaded older history
    setMessages((prev) => {
      if (prev.length === 0) return initialMessages;
      const byId = new Map(prev.map((m) => [m.id, m]));
      let addedNew = false;
      for (const m of initialMessages) {
        if (!byId.has(m.id)) addedNew = true;
        byId.set(m.id, m);
      }
      if (addedNew) stickToBottomRef.current = true;
      return Array.from(byId.values()).sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );
    });
  }, [conversationId, initialMessages, initialHasMore]);

  // Merge immediately-confirmed agent replies so they stay visible without waiting for RSC refresh
  useEffect(() => {
    if (!confirmed || confirmed.length === 0) return;
    setMessages((prev) => {
      const byId = new Map(prev.map((m) => [m.id, m]));
      let added = false;
      for (const m of confirmed) {
        if (!byId.has(m.id)) {
          byId.set(m.id, m);
          added = true;
        }
      }
      if (!added) return prev;
      stickToBottomRef.current = true;
      return Array.from(byId.values()).sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );
    });
  }, [confirmed]);

  // Restore scroll position after prepending older messages, or scroll to bottom on new messages
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    if (restoreScrollRef.current) {
      const { prevHeight, prevTop } = restoreScrollRef.current;
      restoreScrollRef.current = null;
      el.scrollTop = el.scrollHeight - prevHeight + prevTop;
      return;
    }

    if (stickToBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      stickToBottomRef.current = false;
    }
  }, [messages.length, pendingLen]);

  // Scroll to bottom when optimistic message is added
  useEffect(() => {
    if (pendingLen > 0) {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    }
  }, [pendingLen]);

  const loadOlder = useCallback(async () => {
    if (loadingOlder || !hasMore || messages.length === 0) return;
    const oldest = messages[0];
    const el = scrollRef.current;
    setLoadingOlder(true);
    try {
      const params = new URLSearchParams({
        conversationId,
        before: oldest.createdAt,
        limit: "20",
      });
      const res = await fetch(`/api/inbox/messages?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { messages: ThreadMessageItem[]; hasMore: boolean };
      if (el) {
        restoreScrollRef.current = { prevHeight: el.scrollHeight, prevTop: el.scrollTop };
      }
      setHasMore(data.hasMore);
      if (data.messages.length > 0) {
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          const uniqueOlder = data.messages.filter((m) => !existingIds.has(m.id));
          return [...uniqueOlder, ...prev];
        });
      }
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, hasMore, loadingOlder, messages]);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 80;
    if (el.scrollTop <= 60 && hasMore && !loadingOlder) {
      void loadOlder();
    }
  }

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className="scrollbar-thin flex-1 space-y-3 overflow-y-auto bg-[#090c15] bg-[radial-gradient(ellipse_at_top,rgba(79,70,229,0.06),transparent_60%)] p-4"
    >
      {hasMore && (
        <div className="flex justify-center pb-1">
          {loadingOlder ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] px-3 py-1 text-[11px] text-slate-300">
              <Loader2 className="h-3 w-3 animate-spin" />
              {bn ? "পুরনো মেসেজ লোড হচ্ছে…" : "Loading older messages…"}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => void loadOlder()}
              className="rounded-full bg-white/[0.05] px-3 py-1 text-[11px] text-slate-300 transition hover:bg-white/[0.1] hover:text-white"
            >
              {bn ? "আরও পুরনো মেসেজ দেখুন" : "Load older messages"}
            </button>
          )}
        </div>
      )}

      {messages.map((m) => {
        if (m.role === "SYSTEM") {
          return (
            <div key={m.id} className="flex justify-center">
              <span className="rounded-full bg-white/[0.06] px-3 py-1 text-center text-[11px] text-muted-foreground ring-1 ring-white/10">
                {m.content.replace(/\s*\[Product ID:[^\]]+\]/g, "")} · {m.createdAtText}
              </span>
            </div>
          );
        }

        const meta = m.metadata as {
          productCards?: MetaProductCard[];
          quickReplies?: string[];
          imageUrls?: string[];
          stickerUrls?: string[];
          audioUrls?: string[];
          fileUrl?: string;
          fileName?: string;
        } | null;
        const cards = meta?.productCards ?? [];
        const quickReplies = meta?.quickReplies ?? [];
        const customerImages = meta?.imageUrls ?? [];
        const customerStickers = meta?.stickerUrls ?? [];
        const customerAudios = meta?.audioUrls ?? [];
        const attachedFileUrl = meta?.fileUrl;
        const attachedFileName = meta?.fileName;
        const rawCleanText = m.content.replace(/\s*\[Product ID:[^\]]+\]/g, "");
        const isLegacyStickerMessage =
          rawCleanText.includes("[Customer sent a sticker]") ||
          customerImages.some((u) => /t39\.1997|39178562_|sticker/i.test(u));
        const cleanText =
          customerImages.length > 0 || customerStickers.length > 0 || customerAudios.length > 0
            ? rawCleanText
                .replace(/\[Customer sent an? (?:image|sticker)\]/gi, "")
                .replace(/^\[(?:Image|Voice message)\]$/gi, "")
                .trim()
            : rawCleanText;
        const hideAutoImageTag = cleanText.length === 0;
        const isEmojiOnly =
          Boolean(cleanText.trim()) &&
          !/[a-zA-Z0-9\u0980-\u09FF]/.test(cleanText) &&
          Array.from(cleanText.trim()).length <= 6;

        return (
          <div key={m.id} className={cn("flex flex-col gap-2", m.role === "CUSTOMER" ? "items-start" : "items-end")}>
            <div
              className={cn(
                "min-w-0 max-w-[78%] overflow-hidden rounded-2xl p-3 text-sm shadow-soft",
                m.role === "CUSTOMER" && "rounded-bl-md bg-[#161b2c] text-slate-100 ring-1 ring-white/10",
                m.role === "AI" && "rounded-br-md bg-gradient-to-br from-[#1f5bff] to-[#4f80ff] text-white",
                m.role === "AGENT" && "rounded-br-md bg-emerald-600 text-white",
              )}
            >
              {customerImages.length > 0 && (
                <div
                  className={cn(
                    isLegacyStickerMessage
                      ? "flex flex-wrap gap-1.5"
                      : cn("grid gap-2", customerImages.length > 1 ? "grid-cols-2" : "grid-cols-1"),
                    !hideAutoImageTag && cleanText && "mb-2",
                  )}
                >
                  {customerImages.map((url, idx) => (
                    <ImageLightbox
                      key={`${m.id}-img-${idx}`}
                      src={url}
                      alt={
                        isLegacyStickerMessage
                          ? bn
                            ? "কাস্টমারের পাঠানো স্টিকার"
                            : "Customer sticker"
                          : bn
                            ? "কাস্টমারের পাঠানো ছবি"
                            : "Customer image"
                      }
                      closeLabel={bn ? "বন্ধ করুন" : "Close"}
                      openOriginalLabel={bn ? "মূল ছবি খুলুন" : "Open original"}
                      compact={isLegacyStickerMessage}
                    />
                  ))}
                </div>
              )}
              {customerStickers.length > 0 && (
                <div className={cn("flex flex-wrap gap-1.5", !hideAutoImageTag && cleanText && "mb-1.5")}>
                  {customerStickers.map((url, idx) => (
                    <ImageLightbox
                      key={`${m.id}-sticker-${idx}`}
                      src={url}
                      alt={bn ? "কাস্টমারের পাঠানো ইমোজি" : "Customer sticker"}
                      closeLabel={bn ? "বন্ধ করুন" : "Close"}
                      openOriginalLabel={bn ? "মূল ছবি খুলুন" : "Open original"}
                      compact
                    />
                  ))}
                </div>
              )}
              {customerAudios.length > 0 && (
                <div className="mb-2 space-y-1.5">
                  {customerAudios.map((url, idx) => (
                    <audio key={`${m.id}-audio-${idx}`} controls preload="metadata" src={url} className="h-8 w-full min-w-[220px] max-w-[260px]" />
                  ))}
                </div>
              )}
              {!hideAutoImageTag && cleanText && (
                <p className={cn("whitespace-pre-wrap break-words [overflow-wrap:anywhere]", isEmojiOnly && "text-2xl leading-snug")}>
                  {cleanText}
                </p>
              )}
              {attachedFileUrl && (
                <a
                  href={attachedFileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 flex items-center gap-2 rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-xs text-white transition hover:bg-black/30"
                >
                  <FileText className="h-4 w-4 shrink-0 text-emerald-300" />
                  <span className="min-w-0 flex-1 truncate">{attachedFileName || (bn ? "ডকুমেন্ট" : "Document")}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" />
                </a>
              )}
              <p className={cn("mt-1.5 text-[10px]", m.role === "CUSTOMER" ? "text-muted-foreground" : "text-white/70")}>
                {m.role === "AI" ? (bn ? "AI অ্যাসিস্ট্যান্ট" : "AI assistant") : m.role === "AGENT" ? (m.actorName ?? (bn ? "আপনি" : "You")) : bn ? "কাস্টমার" : "Customer"} ·{" "}
                {m.createdAtText}
              </p>
            </div>

            {cards.length > 0 && (
              <div className="scrollbar-thin flex max-w-[85%] gap-2.5 overflow-x-auto pb-1">
                {cards.map((card) => (
                  <div
                    key={card.id}
                    className="w-44 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#121626] shadow-soft"
                  >
                    {card.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={card.imageUrl} alt={card.title} className="h-28 w-full object-cover" loading="lazy" />
                    ) : (
                      <div className="flex h-28 w-full items-center justify-center bg-white/[0.03] text-muted-foreground">
                        <Package className="h-6 w-6" />
                      </div>
                    )}
                    <div className="space-y-1 p-2.5">
                      <p className="line-clamp-2 text-xs font-semibold text-white" title={card.title}>
                        {card.title}
                      </p>
                      <p className="text-[11px] font-medium text-indigo-300">{card.priceText}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {quickReplies.length > 0 && (
              <div className="flex max-w-[85%] flex-wrap justify-end gap-1.5">
                {quickReplies.map((opt) => (
                  <span
                    key={opt}
                    className="rounded-full border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-200"
                  >
                    {opt}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}

      <OptimisticMessageList lang={lang} />
    </div>
  );
}
