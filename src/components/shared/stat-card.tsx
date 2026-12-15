import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "brand" | "emerald" | "amber" | "rose" | "sky" | "violet";

/** Each tone: tinted card surface, border, icon-chip gradient, glow colour, accent line. */
const TONES: Record<Tone, { surface: string; chip: string; glow: string; line: string }> = {
  brand: {
    surface: "border-indigo-500/25 bg-gradient-to-br from-indigo-500/15 via-indigo-500/5 to-[#0b0d14]",
    chip: "from-indigo-500 to-violet-600",
    glow: "rgb(99 102 241 / 0.28)",
    line: "from-indigo-500 via-violet-400 to-transparent",
  },
  violet: {
    surface: "border-violet-500/25 bg-gradient-to-br from-violet-500/15 via-fuchsia-500/5 to-[#0b0d14]",
    chip: "from-[#9b1cff] to-[#d946ef]",
    glow: "rgb(139 92 255 / 0.28)",
    line: "from-[#9b1cff] via-[#d946ef] to-transparent",
  },
  emerald: {
    surface: "border-emerald-500/25 bg-gradient-to-br from-emerald-500/15 via-teal-500/5 to-[#0b0d14]",
    chip: "from-[#10b981] to-[#22d3a6]",
    glow: "rgb(16 185 129 / 0.25)",
    line: "from-[#10b981] via-[#22d3a6] to-transparent",
  },
  amber: {
    surface: "border-amber-500/25 bg-gradient-to-br from-amber-500/15 via-orange-500/5 to-[#0b0d14]",
    chip: "from-[#f59e0b] to-[#ff7a45]",
    glow: "rgb(245 158 11 / 0.25)",
    line: "from-[#f59e0b] via-[#ff7a45] to-transparent",
  },
  rose: {
    surface: "border-rose-500/25 bg-gradient-to-br from-rose-500/15 via-pink-500/5 to-[#0b0d14]",
    chip: "from-[#ff4f8b] to-[#ff3d5a]",
    glow: "rgb(255 79 139 / 0.28)",
    line: "from-[#ff4f8b] via-[#ff3d5a] to-transparent",
  },
  sky: {
    surface: "border-sky-500/25 bg-gradient-to-br from-sky-500/15 via-cyan-500/5 to-[#0b0d14]",
    chip: "from-[#0ea5e9] to-[#22d3ee]",
    glow: "rgb(14 165 233 / 0.25)",
    line: "from-[#0ea5e9] via-[#22d3ee] to-transparent",
  },
};

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "brand",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
}) {
  const t = TONES[tone];
  return (
    <div
      className={cn(
        "group relative min-w-0 overflow-hidden rounded-xl border p-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-4",
        t.surface,
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full opacity-75 blur-2xl transition-opacity group-hover:opacity-100"
        style={{ background: `radial-gradient(circle, ${t.glow}, transparent 70%)` }}
      />
      <div className="relative flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-[11px] font-medium text-slate-300 sm:text-xs">{label}</p>
        {icon && (
          <span
            className={cn(
              "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-white shadow ring-1 ring-white/20 sm:h-8 sm:w-8 [&_svg]:h-3.5 [&_svg]:w-3.5 sm:[&_svg]:h-4 sm:[&_svg]:w-4",
              t.chip,
            )}
          >
            {icon}
          </span>
        )}
      </div>
      <p className="relative mt-1.5 truncate text-xl font-semibold leading-tight tracking-tight text-white tabular-nums sm:text-2xl">{value}</p>
      {hint && <p className="relative mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-400 sm:truncate sm:text-[11px]">{hint}</p>}
      <div aria-hidden className={cn("absolute inset-x-4 bottom-0 h-px bg-gradient-to-r", t.line)} />
    </div>
  );
}

const GRID_COLS = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-2 xl:grid-cols-4" } as const;

/**
 * The one layout every row of StatCards uses: two columns even on a 360px phone (an odd last card
 * spans both), widening to `cols` on larger screens. Change it here to change every stats row.
 */
export function StatGrid({ cols = 4, className, children }: { cols?: 2 | 3 | 4; className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-2.5 sm:gap-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2",
        GRID_COLS[cols],
        className,
      )}
    >
      {children}
    </div>
  );
}
