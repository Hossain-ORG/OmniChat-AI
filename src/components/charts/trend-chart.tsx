"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { localDigits, type Lang } from "@/lib/i18n";

export interface ChartSeries {
  key: string;
  label: string;
  color: string;
  values: number[];
}

interface TrendChartProps {
  /** YYYY-MM-DD days or YYYY-MM months, oldest first. */
  days: string[];
  series: ChartSeries[];
  kind?: "area" | "bar";
  height?: number;
  lang: Lang;
}

const PAD = { top: 12, right: 8, bottom: 26, left: 34 };
const SURFACE = "#0c0e16";

/** Integer-friendly scale: a 1/2/5×10^k step and a max that is a whole number of steps. */
function niceScale(v: number): { max: number; step: number } {
  const raw = Math.max(1, v) / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  const step = Math.max(1, (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow);
  return { max: Math.max(step * 2, Math.ceil(v / step) * step), step };
}

function compact(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(v % 1_000_000 === 0 ? 0 : 1)}M`;
  if (v >= 1000) return `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`;
  return String(Math.round(v));
}

function dayLabel(key: string, lang: Lang, long = false): string {
  // "YYYY-MM" keys are months.
  if (key.length === 7) {
    return new Date(`${key}-01T00:00:00`).toLocaleDateString(lang === "bn" ? "bn-BD" : "en-US", long ? { month: "long", year: "numeric" } : { month: "short" });
  }
  const d = new Date(`${key}T00:00:00`);
  return d.toLocaleDateString(lang === "bn" ? "bn-BD" : "en-US", long ? { weekday: "short", month: "short", day: "numeric" } : { month: "short", day: "numeric" });
}

/**
 * Small dependency-free SVG chart: area/line (multi-series) or bars (single series),
 * with a crosshair + tooltip on hover/focus and a legend when there are 2+ series.
 */
export function TrendChart({ days, series, kind = "area", height = 240, lang }: TrendChartProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const gid = useId().replace(/:/g, "");

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { max, step } = useMemo(() => niceScale(Math.max(1, ...series.flatMap((s) => s.values))), [series]);
  const n = days.length;
  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const innerH = height - PAD.top - PAD.bottom;
  const band = n > 0 ? innerW / n : 0;
  const xAt = (i: number) => (kind === "bar" ? PAD.left + band * i + band / 2 : PAD.left + (n <= 1 ? innerW / 2 : (innerW * i) / (n - 1)));
  const yAt = (v: number) => PAD.top + innerH - (v / max) * innerH;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const labelEvery = width < 420 ? 4 : width < 640 ? 3 : 2;
  const total = (s: ChartSeries) => s.values.reduce((a, b) => a + b, 0);

  function indexFromX(clientX: number) {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || n === 0) return null;
    const x = clientX - rect.left - PAD.left;
    const i = kind === "bar" ? Math.floor(x / band) : Math.round((x / innerW) * (n - 1));
    return Math.min(n - 1, Math.max(0, i));
  }

  const linePath = (vals: number[]) => vals.map((v, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(" ");
  const areaPath = (vals: number[]) => `${linePath(vals)} L${xAt(n - 1).toFixed(1)},${yAt(0)} L${xAt(0).toFixed(1)},${yAt(0)} Z`;

  const tipLeft = hover !== null ? Math.min(Math.max(xAt(hover), 90), Math.max(90, width - 90)) : 0;

  return (
    <div>
      {series.length > 1 && (
        <ul className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-300">
          {series.map((s) => (
            <li key={s.key} className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
              {s.label}
              <span className="font-semibold tabular-nums text-white">{localDigits(total(s).toLocaleString("en-US"), lang)}</span>
            </li>
          ))}
        </ul>
      )}
      <div
        ref={wrapRef}
        className="relative w-full select-none outline-none"
        style={{ height }}
        tabIndex={0}
        role="img"
        aria-label={series.map((s) => `${s.label}: ${total(s)}`).join(", ")}
        onMouseMove={(e) => setHover(indexFromX(e.clientX))}
        onMouseLeave={() => setHover(null)}
        onTouchStart={(e) => setHover(indexFromX(e.touches[0].clientX))}
        onTouchMove={(e) => setHover(indexFromX(e.touches[0].clientX))}
        onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") setHover((h) => Math.min(n - 1, (h ?? -1) + 1));
          if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? n) - 1));
        }}
      >
        {width > 0 && (
          <svg width={width} height={height} className="block overflow-visible">
            <defs>
              {series.map((s) => (
                <linearGradient key={s.key} id={`${gid}-${s.key}`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={kind === "bar" ? 1 : 0.28} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={kind === "bar" ? 0.55 : 0} />
                </linearGradient>
              ))}
            </defs>

            {ticks.map((tv) => (
              <g key={tv}>
                <line x1={PAD.left} x2={width - PAD.right} y1={yAt(tv)} y2={yAt(tv)} className="chart-grid" stroke="rgb(255 255 255 / 0.06)" strokeDasharray={tv === 0 ? undefined : "3 4"} />
                <text x={PAD.left - 8} y={yAt(tv)} dy="0.32em" textAnchor="end" className="fill-slate-500 text-[10px] tabular-nums">
                  {localDigits(compact(tv), lang)}
                </text>
              </g>
            ))}

            {days.map((d, i) =>
              i % labelEvery === (n - 1) % labelEvery ? (
                <text key={d} x={xAt(i)} y={height - 6} textAnchor="middle" className="fill-slate-500 text-[10px]">
                  {dayLabel(d, lang)}
                </text>
              ) : null,
            )}

            {kind === "bar" &&
              series[0]?.values.map((v, i) => {
                const w = Math.max(3, Math.min(28, band - 6));
                const h = Math.max(v > 0 ? 3 : 0, yAt(0) - yAt(v));
                const x = xAt(i) - w / 2;
                const y = yAt(0) - h;
                const r = Math.min(4, w / 2, h);
                return (
                  <path
                    key={days[i]}
                    d={`M${x},${yAt(0)} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${yAt(0)} Z`}
                    fill={`url(#${gid}-${series[0].key})`}
                    opacity={hover === null || hover === i ? 1 : 0.45}
                    className="transition-opacity"
                  />
                );
              })}

            {kind === "area" &&
              series.map((s) => (
                <g key={s.key}>
                  <path d={areaPath(s.values)} fill={`url(#${gid}-${s.key})`} />
                  <path d={linePath(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                </g>
              ))}

            {hover !== null && (
              <g pointerEvents="none">
                <line x1={xAt(hover)} x2={xAt(hover)} y1={PAD.top} y2={yAt(0)} className="chart-cursor" stroke="rgb(255 255 255 / 0.25)" strokeDasharray="2 3" />
                {kind === "area" &&
                  series.map((s) => <circle key={s.key} cx={xAt(hover)} cy={yAt(s.values[hover])} r={4.5} fill={s.color} stroke={SURFACE} strokeWidth={2} />)}
              </g>
            )}
          </svg>
        )}

        {hover !== null && width > 0 && (
          <div
            className="pointer-events-none absolute top-0 z-10 min-w-[150px] -translate-x-1/2 rounded-xl border border-white/10 bg-[#11131d]/95 px-3 py-2 text-xs shadow-2xl backdrop-blur"
            style={{ left: tipLeft }}
          >
            <p className="mb-1.5 font-medium text-slate-300">{dayLabel(days[hover], lang, true)}</p>
            {series.map((s) => (
              <p key={s.key} className="flex items-center justify-between gap-4 py-0.5">
                <span className="flex items-center gap-2 text-slate-400">
                  <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                  {s.label}
                </span>
                <span className="font-semibold tabular-nums text-white">{localDigits(s.values[hover].toLocaleString("en-US"), lang)}</span>
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
