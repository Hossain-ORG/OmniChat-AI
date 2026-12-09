import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "brand" | "emerald" | "amber" | "rose" | "sky" | "violet";

/** Each tone: icon-chip gradient, glow colour, accent line. */
const TONES: Record<Tone, { chip: string; glow: string; line: string }> = {
  brand: { chip: "from-[#1a7bff] to-[#5b5bff]", glow: "rgb(26 123 255 / 0.30)", line: "from-[#1a7bff] via-[#5b8cff] to-transparent" },
  violet: { chip: "from-[#8b5cff] to-[#d946ef]", glow: "rgb(139 92 255 / 0.30)", line: "from-[#8b5cff] via-[#d946ef] to-transparent" },
  emerald: { chip: "from-[#10b981] to-[#22d3a6]", glow: "rgb(16 185 129 / 0.28)", line: "from-[#10b981] via-[#22d3a6] to-transparent" },
  amber: { chip: "from-[#f59e0b] to-[#ff7a45]", glow: "rgb(245 158 11 / 0.28)", line: "from-[#f59e0b] via-[#ff7a45] to-transparent" },
  rose: { chip: "from-[#ff4f8b] to-[#ff3d5a]", glow: "rgb(255 79 139 / 0.30)", line: "from-[#ff4f8b] via-[#ff3d5a] to-transparent" },
  sky: { chip: "from-[#0ea5e9] to-[#22d3ee]", glow: "rgb(14 165 233 / 0.28)", line: "from-[#0ea5e9] via-[#22d3ee] to-transparent" },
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
    <div className="rgb-border group relative overflow-hidden rounded-2xl bg-[#0b0d14]/90 p-5 transition-transform duration-300 hover:-translate-y-0.5">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full opacity-80 blur-2xl transition-opacity group-hover:opacity-100"
        style={{ background: `radial-gradient(circle, ${t.glow}, transparent 70%)` }}
      />
      <div className="relative flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-slate-400">{label}</p>
        {icon && (
          <span
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-lg ring-1 ring-white/20 [&_svg]:h-[18px] [&_svg]:w-[18px]",
              t.chip,
            )}
          >
            {icon}
          </span>
        )}
      </div>
      <p className="relative mt-2 text-[30px] font-semibold leading-tight tracking-tight text-white tabular-nums">{value}</p>
      {hint && <p className="relative mt-1 text-xs text-slate-400">{hint}</p>}
      <div aria-hidden className={cn("absolute inset-x-5 bottom-0 h-px bg-gradient-to-r", t.line)} />
    </div>
  );
}
