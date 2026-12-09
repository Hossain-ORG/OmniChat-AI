import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

/** 1910 → "১৯১০"; with `grouping` → "১,৯১০". */
export function toBn(value: number | string, grouping = false): string {
  const text = typeof value === "number" && grouping ? value.toLocaleString("en-US") : String(value);
  return text.replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      data-reveal
      className={cn(
        "inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-brand-300/90",
        className,
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-brand-400 to-fuchsia-400 shadow-[0_0_12px_2px_rgb(129_140_248/0.6)]" />
      {children}
    </p>
  );
}

/**
 * Splits a heading into words wrapped in clip masks so `LandingMotion` can slide each word up.
 * Splitting happens on spaces only – Bangla conjuncts and matras are never broken apart.
 */
export function SplitWords({ text, className, wordClassName }: { text: string; className?: string; wordClassName?: string }) {
  const words = text.split(" ");
  return (
    <span className={className}>
      {words.map((word, i) => (
        <Fragment key={`${word}-${i}`}>
          <span className="reveal-mask">
            <span data-split-word className={cn("inline-block will-change-transform", wordClassName)}>
              {word}
            </span>
          </span>
          {i < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </span>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  accent,
  description,
  align = "left",
  className,
}: {
  eyebrow: string;
  title: string;
  accent?: string;
  description?: ReactNode;
  align?: "left" | "center";
  className?: string;
}) {
  return (
    <div className={cn("max-w-3xl", align === "center" && "mx-auto text-center", className)}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 data-split className="mt-5 font-display text-[2.1rem] font-bold leading-[1.12] tracking-tight text-white sm:text-5xl">
        <SplitWords text={title} />
        {accent ? (
          <>
            {" "}
            <SplitWords text={accent} wordClassName="text-gradient" />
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

/** A soft radial glow used as section background decoration. */
export function Glow({ className }: { className?: string }) {
  return <div aria-hidden className={cn("pointer-events-none absolute rounded-full blur-[120px]", className)} />;
}

/* ------------------------------------------------------------------ */
/* Phone + chat mock                                                   */
/* ------------------------------------------------------------------ */

export function PhoneFrame({
  children,
  title = "Rakib's Gadget Hub",
  subtitle = "সাধারণত সাথে সাথে উত্তর দেয়",
  channel = "messenger",
  initials = "RG",
  className,
}: {
  children: ReactNode;
  initials?: string;
  title?: string;
  subtitle?: string;
  channel?: "messenger" | "instagram" | "web";
  className?: string;
}) {
  const accent =
    channel === "instagram"
      ? "from-amber-400 via-pink-500 to-violet-600"
      : channel === "web"
        ? "from-brand-500 to-violet-600"
        : "from-sky-400 to-blue-600";
  return (
    <div
      className={cn(
        "relative w-[290px] rounded-[2.6rem] border border-white/10 bg-gradient-to-b from-slate-800 to-slate-900 p-[9px] shadow-[0_40px_120px_-30px_rgb(79_70_229/0.55),0_0_0_1px_rgb(255_255_255/0.04)_inset]",
        className,
      )}
    >
      <div className="relative flex h-[560px] flex-col overflow-hidden rounded-[2.1rem] bg-[#0c0d1d]">
        <div className="absolute left-1/2 top-2 z-20 h-6 w-24 -translate-x-1/2 rounded-full bg-black" />
        <div className="flex items-center justify-between px-6 pb-1 pt-3 text-[11px] font-semibold text-slate-300">
          <span>11:42</span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-3 rounded-sm bg-slate-300/80" />
            <span className="h-2 w-4 rounded-sm border border-slate-300/80" />
          </span>
        </div>
        <div className="flex items-center gap-2.5 border-b border-white/5 px-4 pb-3 pt-3">
          <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white", accent)}>
            {initials}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-white">{title}</p>
            <p className="flex items-center gap-1 text-[10.5px] text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {subtitle}
            </p>
          </div>
        </div>
        <div className="relative flex-1 overflow-hidden">{children}</div>
        <div className="flex items-center gap-2 border-t border-white/5 px-3 py-2.5">
          <div className="h-8 flex-1 rounded-full bg-white/5 px-3 text-[11px] leading-8 text-slate-500">মেসেজ লিখুন…</div>
          <div className={cn("h-8 w-8 rounded-full bg-gradient-to-br", accent)} />
        </div>
      </div>
    </div>
  );
}

export function Bubble({
  from,
  children,
  className,
  ...rest
}: {
  from: "customer" | "ai" | "agent";
  children: ReactNode;
  className?: string;
} & Record<`data-${string}`, string | number | boolean | undefined>) {
  return (
    <div className={cn("flex", from === "customer" ? "justify-end" : "justify-start", className)} {...rest}>
      <div
        className={cn(
          "max-w-[82%] rounded-2xl px-3.5 py-2 text-[12.5px] leading-relaxed",
          from === "customer" && "rounded-br-md bg-gradient-to-br from-brand-500 to-violet-600 text-white",
          from === "ai" && "rounded-bl-md border border-white/[0.06] bg-white/[0.07] text-slate-100",
          from === "agent" && "rounded-bl-md border border-amber-400/20 bg-amber-400/10 text-amber-50",
        )}
      >
        {from !== "customer" ? (
          <span className={cn("mb-0.5 block text-[9.5px] font-semibold uppercase tracking-wider", from === "ai" ? "text-brand-300" : "text-amber-300")}>
            {from === "ai" ? "✦ OmniChat AI" : "নুসরাত · টিম"}
          </span>
        ) : null}
        {children}
      </div>
    </div>
  );
}

export function TypingDots({ className, ...rest }: { className?: string } & Record<`data-${string}`, string | undefined>) {
  return (
    <div className={cn("invisible flex justify-start", className)} {...rest}>
      <div className="flex items-center gap-1 rounded-2xl rounded-bl-md border border-white/[0.06] bg-white/[0.07] px-3.5 py-3">
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-300" style={{ animationDelay: `${i * 140}ms` }} />
        ))}
      </div>
    </div>
  );
}

export function ProductCard({ name, price, stock, hue = "from-sky-500/30 to-brand-500/30" }: { name: string; price: string; stock: string; hue?: string }) {
  return (
    <div className="w-[180px] shrink-0 overflow-hidden rounded-xl border border-white/10 bg-white/[0.06]">
      <div className={cn("relative h-20 bg-gradient-to-br", hue)}>
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgb(255_255_255/0.35),transparent_55%)]" />
        <div className="absolute bottom-2 left-1/2 h-10 w-16 -translate-x-1/2 rounded-full border-4 border-white/70 border-t-transparent" />
      </div>
      <div className="p-2.5">
        <p className="truncate text-[11.5px] font-semibold text-white">{name}</p>
        <div className="mt-1 flex items-center justify-between">
          <span className="text-[12px] font-bold text-brand-200">{price}</span>
          <span className="rounded-full bg-emerald-400/15 px-1.5 py-0.5 text-[9.5px] font-medium text-emerald-300">{stock}</span>
        </div>
      </div>
    </div>
  );
}

export function OrderCard({
  number,
  lines,
  total,
  payment = "ক্যাশ অন ডেলিভারি",
  className,
}: {
  number: string;
  lines: { label: string; amount: string }[];
  total: string;
  payment?: string;
  className?: string;
}) {
  return (
    <div className={cn("rounded-xl border border-emerald-400/25 bg-emerald-400/[0.08] p-3", className)}>
      <div className="flex items-center gap-2">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 text-[10px] font-bold text-emerald-950">✓</span>
        <span className="text-[12px] font-semibold text-emerald-200">অর্ডার {number} কনফার্ম</span>
      </div>
      <div className="mt-2 space-y-1 text-[11px] text-slate-300">
        {lines.map((l) => (
          <div key={l.label} className="flex justify-between gap-3">
            <span>{l.label}</span>
            <span className="shrink-0">{l.amount}</span>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t border-white/10 pt-1 font-semibold text-white">
          <span>মোট · {payment}</span>
          <span className="shrink-0">{total}</span>
        </div>
      </div>
    </div>
  );
}
