"use client";

import { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";

const HOURS = ["12", "01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11"];
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));
const PERIODS = ["AM", "PM"] as const;

function parseTime12h(value: string): { hour: string; minute: string; period: "AM" | "PM" } {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return { hour: "10", minute: "00", period: "AM" };
  const h = match[1].padStart(2, "0");
  const m = MINUTES.includes(match[2]) ? match[2] : "00";
  const p = match[3].toUpperCase() === "PM" ? "PM" : "AM";
  return {
    hour: HOURS.includes(h) ? h : "10",
    minute: m,
    period: p,
  };
}

export function TimePicker12h({
  value,
  onChange,
  placeholder = "Select time",
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const parsed = parseTime12h(value);

  function updatePart(patch: Partial<{ hour: string; minute: string; period: "AM" | "PM" }>) {
    const next = { ...parsed, ...patch };
    const displayHour = String(Number(next.hour));
    onChange(`${displayHour}:${next.minute} ${next.period}`);
  }

  return (
    <div ref={rootRef} className={cn("relative w-full", className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 w-full items-center justify-between gap-1.5 rounded-lg border border-input bg-white/[0.03] px-2.5 text-xs text-white shadow-soft transition-colors hover:bg-white/[0.06] focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20"
      >
        <span className={cn("truncate tabular-nums", !value && "text-muted-foreground/70")}>
          {value || placeholder}
        </span>
        <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-1.5 w-52 rounded-xl border border-white/10 bg-[#0d101b] p-2.5 shadow-2xl">
          <div className="grid grid-cols-3 gap-1.5">
            <div className="scrollbar-thin max-h-44 space-y-1 overflow-y-auto pr-0.5">
              {HOURS.map((h) => {
                const active = parsed.hour === h && Boolean(value);
                return (
                  <button
                    key={h}
                    type="button"
                    onClick={() => updatePart({ hour: h })}
                    className={cn(
                      "w-full rounded-md py-1 text-center text-xs tabular-nums transition",
                      active ? "bg-indigo-600 font-semibold text-white" : "text-slate-300 hover:bg-white/[0.08]",
                    )}
                  >
                    {h}
                  </button>
                );
              })}
            </div>

            <div className="scrollbar-thin max-h-44 space-y-1 overflow-y-auto pr-0.5">
              {MINUTES.map((m) => {
                const active = parsed.minute === m && Boolean(value);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => updatePart({ minute: m })}
                    className={cn(
                      "w-full rounded-md py-1 text-center text-xs tabular-nums transition",
                      active ? "bg-indigo-600 font-semibold text-white" : "text-slate-300 hover:bg-white/[0.08]",
                    )}
                  >
                    {m}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1">
              {PERIODS.map((p) => {
                const active = parsed.period === p && Boolean(value);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => updatePart({ period: p })}
                    className={cn(
                      "w-full rounded-md py-1.5 text-center text-xs font-medium transition",
                      active ? "bg-indigo-600 font-semibold text-white" : "text-slate-300 hover:bg-white/[0.08]",
                    )}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
