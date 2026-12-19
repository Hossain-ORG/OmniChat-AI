import Image from "next/image";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { ArrowRight, Camera, ChevronLeft, Image as ImageIcon, Info, Mic, Phone, PlusCircle, Smile, ThumbsUp, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Lang } from "@/lib/i18n";

export type { Lang };

/** The landing page's copy in the reader's language: `tr(lang, "English", "বাংলা")`. */
export const tr = <T,>(lang: Lang, en: T, bn: T): T => (lang === "en" ? en : bn);

/** A number in the reader's digits (Bangla digits for bn). */
export const num = (lang: Lang, value: number | string) => (lang === "en" ? String(value) : toBn(value));

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
export function toBn(value: number | string): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

export const MESSENGER_BLUE = "#0A7CFF";

export function HomeLogo({ lang }: { lang: Lang }) {
  return (
    <Link href="/" className="inline-flex items-center" aria-label={tr(lang, "Aialap home", "Aialap হোম")}>
      <Image
        src="/main-logo-light.png"
        alt="Aialap — Auto Reply. More Sales."
        width={2196}
        height={608}
        priority
        className="h-8 w-auto object-contain"
      />
    </Link>
  );
}

/** Heading text split into masked words (animated by HomeMotion via `data-words`). */
export function Words({ text, className }: { text: string; className?: string }) {
  const words = text.split(" ");
  return (
    <>
      {words.map((w, i) => (
        <Fragment key={`${w}-${i}`}>
          <span className="hm-mask">
            <span data-word className={cn("inline-block will-change-transform", className)}>
              {w}
            </span>
          </span>
          {i < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </>
  );
}

export function Kicker({ children }: { children: ReactNode }) {
  return (
    <p data-reveal className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[12px] font-medium text-slate-300">
      <span className="hm-grad-bg h-1.5 w-1.5 rounded-full" />
      {children}
    </p>
  );
}

export function SectionHead({
  kicker,
  title,
  accent,
  description,
  align = "left",
  className,
}: {
  kicker: string;
  title: string;
  accent?: string;
  description?: ReactNode;
  align?: "left" | "center";
  className?: string;
}) {
  return (
    <div className={cn("max-w-3xl", align === "center" && "mx-auto text-center", className)}>
      <Kicker>{kicker}</Kicker>
      <h2 data-words className="mt-5 font-display text-[2.1rem] font-bold leading-[1.15] tracking-tight text-white sm:text-5xl">
        <Words text={title} />
        {accent ? (
          <>
            {" "}
            <Words text={accent} className="hm-grad" />
          </>
        ) : null}
      </h2>
      {description ? (
        <p data-reveal className="mt-5 text-pretty text-base leading-relaxed text-slate-400 sm:text-lg">
          {description}
        </p>
      ) : null}
    </div>
  );
}

export function Glow({ className }: { className?: string }) {
  return <div aria-hidden className={cn("pointer-events-none absolute rounded-full blur-[130px]", className)} />;
}

export function PrimaryCta({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "hm-grad-bg group relative inline-flex h-12 items-center justify-center gap-2 overflow-hidden rounded-full px-7 text-[15px] font-semibold text-white shadow-[0_12px_40px_-10px_rgb(0_125_249/0.9)] transition-transform hover:-translate-y-0.5",
        className,
      )}
    >
      <span aria-hidden className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
      <span className="relative">{children}</span>
      <ArrowRight className="relative h-4 w-4 transition-transform group-hover:translate-x-1" />
    </Link>
  );
}

export function GhostCta({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a
      href={href}
      className={cn(
        "inline-flex h-12 items-center justify-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-6 text-[15px] font-semibold text-slate-200 backdrop-blur transition-colors hover:bg-white/[0.09] hover:text-white",
        className,
      )}
    >
      {children}
    </a>
  );
}

/* ------------------------------------------------------------------ */
/* Phone with a light Messenger / Instagram chat UI                    */
/* ------------------------------------------------------------------ */

export function PhoneShell({
  children,
  name,
  initials,
  app = "messenger",
  className,
}: {
  children: ReactNode;
  name: string;
  initials: string;
  app?: "messenger" | "instagram";
  className?: string;
}) {
  const accent = app === "instagram" ? "#1F1F1F" : MESSENGER_BLUE;
  return (
    <div
      className={cn(
        "relative w-[300px] rounded-[3.1rem] bg-gradient-to-b from-[#3a3d44] via-[#1c1e22] to-[#2c2f35] p-[10px] shadow-[0_50px_120px_-30px_rgb(10_124_255/0.45),0_0_0_1px_rgb(255_255_255/0.08)] sm:w-[320px]",
        className,
      )}
    >
      {/* Side buttons */}
      <span aria-hidden className="absolute -left-[3px] top-28 h-8 w-[3px] rounded-l bg-[#2c2f35]" />
      <span aria-hidden className="absolute -left-[3px] top-40 h-14 w-[3px] rounded-l bg-[#2c2f35]" />
      <span aria-hidden className="absolute -right-[3px] top-36 h-20 w-[3px] rounded-r bg-[#2c2f35]" />

      <div className="relative flex h-[600px] flex-col overflow-hidden rounded-[2.5rem] bg-white sm:h-[640px]">
        {/* Status bar + island */}
        <div className="relative flex h-11 shrink-0 items-center justify-between px-7 text-[13px] font-semibold text-black">
          <span>11:42</span>
          <span className="absolute left-1/2 top-2.5 h-[26px] w-[92px] -translate-x-1/2 rounded-full bg-black" />
          <span className="flex items-center gap-1">
            <span className="flex items-end gap-[2px]">
              {[4, 6, 8, 10].map((h) => (
                <span key={h} className="w-[3px] rounded-sm bg-black" style={{ height: h }} />
              ))}
            </span>
            <span className="ml-1 h-[11px] w-[22px] rounded-[3px] border border-black/60 p-[1.5px]">
              <span className="block h-full w-3/4 rounded-[1px] bg-black" />
            </span>
          </span>
        </div>

        {/* App header */}
        <div className="flex shrink-0 items-center gap-2.5 border-b border-black/[0.07] px-3 pb-2.5 pt-1">
          <ChevronLeft className="h-6 w-6" style={{ color: accent }} />
          <span className="relative">
            <span
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-full text-[12px] font-bold text-white",
                app === "instagram" ? "bg-gradient-to-tr from-[#FEDA75] via-[#D62976] to-[#4F5BD5]" : "bg-[#111]",
              )}
            >
              {initials}
            </span>
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-[#31A24C]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold leading-tight text-black">{name}</p>
            <p className="text-[11.5px] text-black/50">Active now</p>
          </div>
          <Phone className="h-[19px] w-[19px]" style={{ color: accent }} />
          <Video className="ml-2 h-[21px] w-[21px]" style={{ color: accent }} />
          {app === "messenger" ? <Info className="ml-2 h-[19px] w-[19px]" style={{ color: accent }} /> : null}
        </div>

        {/* Chat */}
        <div className="relative flex-1 overflow-hidden bg-white">{children}</div>

        {/* Composer */}
        <div className="flex shrink-0 items-center gap-2.5 px-3 pb-6 pt-2">
          {app === "messenger" ? (
            <>
              <PlusCircle className="h-[22px] w-[22px] text-white" fill={MESSENGER_BLUE} />
              <Camera className="h-[21px] w-[21px]" style={{ color: MESSENGER_BLUE }} />
              <ImageIcon className="h-[21px] w-[21px]" style={{ color: MESSENGER_BLUE }} />
              <Mic className="h-[21px] w-[21px]" style={{ color: MESSENGER_BLUE }} />
            </>
          ) : (
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#3797F0]">
              <Camera className="h-4 w-4 text-white" />
            </span>
          )}
          <div className="flex h-9 flex-1 items-center justify-between rounded-full bg-[#F0F2F5] px-3.5 text-[14px] text-black/40">
            {app === "messenger" ? "Aa" : "Message..."}
            <Smile className="h-[18px] w-[18px]" style={{ color: app === "messenger" ? MESSENGER_BLUE : "#111" }} />
          </div>
          {app === "messenger" ? <ThumbsUp className="h-[22px] w-[22px]" style={{ color: MESSENGER_BLUE }} fill={MESSENGER_BLUE} /> : null}
        </div>
        <span aria-hidden className="absolute bottom-1.5 left-1/2 h-[5px] w-32 -translate-x-1/2 rounded-full bg-black" />
      </div>
    </div>
  );
}

/** Outgoing (customer) message: blue bubble on the right. */
export function Out({ children, ig = false, ...rest }: { children: ReactNode; ig?: boolean } & Record<`data-${string}`, string>) {
  return (
    <div className="flex justify-end" {...rest}>
      <div
        className={cn("max-w-[78%] rounded-[20px] px-3.5 py-2 text-[14px] leading-snug text-white", ig ? "bg-[#3797F0]" : "bg-[#0A7CFF]")}
      >
        {children}
      </div>
    </div>
  );
}

/** Incoming (page / AI) message: grey bubble with the page avatar. */
export function In({ children, initials, ig = false, ...rest }: { children: ReactNode; initials: string; ig?: boolean } & Record<`data-${string}`, string>) {
  return (
    <div className="flex items-end gap-2" {...rest}>
      <span
        className={cn(
          "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white",
          ig ? "bg-gradient-to-tr from-[#FEDA75] via-[#D62976] to-[#4F5BD5]" : "bg-[#111]",
        )}
      >
        {initials}
      </span>
      <div className="max-w-[78%] whitespace-pre-line rounded-[20px] bg-[#F0F0F0] px-3.5 py-2 text-[14px] leading-snug text-black">{children}</div>
    </div>
  );
}

export function TypingBubble({ initials, ...rest }: { initials: string } & Record<`data-${string}`, string>) {
  return (
    <div className="flex items-end gap-2" {...rest}>
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#111] text-[9px] font-bold text-white">{initials}</span>
      <div className="flex items-center gap-1 rounded-[20px] bg-[#F0F0F0] px-4 py-3">
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-black/35" style={{ animationDelay: `${i * 150}ms` }} />
        ))}
      </div>
    </div>
  );
}

export type MockProduct = { title: string; price: string; note?: string; image: ReactNode; tint: string };

/** Messenger Generic Template carousel, the product cards the AI sends in chat. */
export function ProductCards({
  initials,
  products,
  lang,
  ...rest
}: { initials: string; products: MockProduct[]; lang: Lang } & Record<`data-${string}`, string>) {
  return (
    <div className="flex items-end gap-2" {...rest}>
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#111] text-[9px] font-bold text-white">{initials}</span>
      <div className="-mr-3 flex min-w-0 flex-1 gap-2 overflow-hidden">
        {products.map((p, i) => (
          <div key={p.title} className="w-[196px] shrink-0 overflow-hidden rounded-[18px] border border-black/[0.08] bg-white">
            <div className={cn("relative flex h-[104px] items-center justify-center", p.tint)}>
              {p.image}
              {p.note ? (
                <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">{p.note}</span>
              ) : null}
            </div>
            <div className="px-3 pb-2 pt-2">
              <p className="truncate text-[13.5px] font-semibold leading-tight text-black">{p.title}</p>
              <p className="mt-0.5 text-[12px] text-black/55">{p.price}</p>
            </div>
            <div
              {...(i === 0 ? { "data-chat-tap": "" } : {})}
              className="relative overflow-hidden border-t border-black/[0.08] py-1.5 text-center text-[13px] font-semibold text-[#0A7CFF]"
            >
              {i === 0 ? <span data-chat-ripple aria-hidden className="absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 scale-0 rounded-full bg-[#0A7CFF]/20" /> : null}
              <span className="relative">{tr(lang, "I want this", "এটি নিতে চাই")}</span>
            </div>
            <div className="border-t border-black/[0.08] py-1.5 text-center text-[13px] font-semibold text-[#0A7CFF]">{tr(lang, "Details", "বিস্তারিত")}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
