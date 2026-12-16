"use client";

import { ExternalLink, ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";
import { cardActionMessage, storedCardLabel } from "@/lib/card-buttons";

/** Card / photo / voice / quick-reply extras of an AI reply, as /api/widget/chat returns them. */
export interface SandboxCard {
  title: string;
  priceText: string;
  imageUrl: string | null;
  kind: "PRODUCT" | "SERVICE";
  inStock: boolean;
  duration: string | null;
  url: string | null;
  /** Main button text; null = hidden by the merchant; missing (older replies) = default. */
  action?: string | null;
}

export interface SandboxExtras {
  cards?: SandboxCard[];
  images?: string[];
  audios?: string[];
  quickReplies?: string[];
}

export function pickSandboxExtras(m: SandboxExtras): SandboxExtras {
  return {
    ...(m.cards?.length ? { cards: m.cards } : {}),
    ...(m.images?.length ? { images: m.images } : {}),
    ...(m.audios?.length ? { audios: m.audios } : {}),
    ...(m.quickReplies?.length ? { quickReplies: m.quickReplies } : {}),
  };
}

const URL_RE = /(https?:\/\/[^\s<>"']+)/gi;

/** Message text with every http(s) link clickable, the way the website widget shows it. */
export function LinkifiedText({ text }: { text: string }) {
  const parts = text.split(URL_RE);
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return part;
        // Trailing punctuation is part of the sentence, not the link.
        const url = part.replace(/[.,!?।:;)]+$/, "");
        const tail = part.slice(url.length);
        return (
          <span key={i}>
            <a href={url} target="_blank" rel="noopener noreferrer" className="text-[#7db4ff] underline underline-offset-2 hover:text-white">
              {url.replace(/^https?:\/\/(www\.)?/i, "")}
            </a>
            {tail}
          </span>
        );
      })}
    </>
  );
}

export function SandboxReplyExtras({
  extras,
  onSend,
  showQuickReplies,
  disabled,
}: {
  extras: SandboxExtras;
  onSend: (text: string) => void;
  /** Quick replies only make sense under the latest reply. */
  showQuickReplies: boolean;
  disabled: boolean;
}) {
  const { cards, images, audios, quickReplies } = extras;
  return (
    <>
      {images && images.length > 0 && (
        <div className="grid max-w-[320px] grid-cols-2 gap-1.5">
          {images.map((src) => (
            <a key={src} href={src} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border border-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" loading="lazy" className="aspect-square w-full object-cover" />
            </a>
          ))}
        </div>
      )}

      {audios?.map((src) => (
        <audio key={src} controls preload="none" src={src} className="h-10 w-full max-w-[280px]" />
      ))}

      {cards && cards.length > 0 && (
        <div className="-mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1.5 [scrollbar-width:thin]">
          {cards.map((c) => {
            const isService = c.kind === "SERVICE";
            const outOfStock = !isService && !c.inStock;
            const price = c.priceText.replace(/^\s*(দাম|ফি)\s*/, "");
            const label = storedCardLabel(c.kind, c.action);
            return (
              <div key={`${c.title}-${c.url ?? ""}`} className="flex w-44 shrink-0 flex-col overflow-hidden rounded-xl border border-white/10 bg-white/[0.04]">
                <div className="relative aspect-square bg-white/[0.04]">
                  {c.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.imageUrl} alt={c.title} loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-slate-500">
                      <ShoppingBag className="h-8 w-8" />
                    </div>
                  )}
                  {outOfStock && (
                    <span className="absolute left-2 top-2 rounded-full bg-rose-500/90 px-2 py-0.5 text-[10px] font-semibold text-white">স্টক শেষ</span>
                  )}
                </div>
                <div className="flex-1 space-y-0.5 p-2.5">
                  <p className="line-clamp-2 text-xs font-semibold text-white" title={c.title}>
                    {c.title}
                  </p>
                  {price && <p className="text-xs font-semibold text-emerald-300">{price}</p>}
                  {c.duration && <p className="text-[11px] text-slate-400">⏱ {c.duration}</p>}
                </div>
                <div className={cn("grid gap-1.5 p-2.5 pt-0", label ? "grid-cols-2" : "grid-cols-1")}>
                  {c.url ? (
                    <a
                      href={c.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 px-2 py-1.5 text-[11px] text-slate-200 hover:bg-white/[0.08]"
                    >
                      বিস্তারিত <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onSend(`${c.title} সম্পর্কে বিস্তারিত জানতে চাই`)}
                      className="rounded-lg border border-white/10 px-2 py-1.5 text-[11px] text-slate-200 hover:bg-white/[0.08] disabled:opacity-50"
                    >
                      বিস্তারিত
                    </button>
                  )}
                  {label && (
                    <button
                      type="button"
                      disabled={disabled || outOfStock}
                      onClick={() => onSend(cardActionMessage(label, c.title))}
                      title={label}
                      className="truncate rounded-lg bg-primary px-2 py-1.5 text-[11px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                    >
                      {label}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showQuickReplies && quickReplies && quickReplies.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {quickReplies.map((q) => (
            <button
              key={q}
              type="button"
              disabled={disabled}
              onClick={() => onSend(q)}
              className={cn(
                "rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 text-xs text-indigo-200 transition hover:bg-indigo-500/20 disabled:opacity-50",
              )}
            >
              {q}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
