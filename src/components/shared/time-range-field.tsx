"use client";

import { TimePicker12h } from "@/components/shared/time-picker-12h";

/** "21:30" → "9:30 PM" (TimePicker12h's format). */
function to12h(value: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return "";
  const h = Number(match[1]);
  return `${h % 12 === 0 ? 12 : h % 12}:${match[2]} ${h < 12 ? "AM" : "PM"}`;
}

/** "9:30 PM" → "21:30" (the form's format). */
function to24h(value: string): string {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(value.trim());
  if (!match) return value;
  let h = Number(match[1]) % 12;
  if (match[3].toUpperCase() === "PM") h += 12;
  return `${String(h).padStart(2, "0")}:${match[2]}`;
}

/** From–to time picker on "HH:MM" values, shown as 12-hour times. */
export function TimeRangeField({
  start,
  end,
  onStartChange,
  onEndChange,
  bn,
  disabled,
}: {
  start: string;
  end: string;
  onStartChange: (next: string) => void;
  onEndChange: (next: string) => void;
  bn: boolean;
  disabled?: boolean;
}) {
  return (
    <div className={disabled ? "pointer-events-none flex items-center gap-2 opacity-60" : "flex items-center gap-2"}>
      <div className="min-w-0 flex-1">
        <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-slate-500">{bn ? "শুরু" : "From"}</p>
        <TimePicker12h value={to12h(start)} placeholder={bn ? "শুরু" : "From"} onChange={(v) => onStartChange(to24h(v))} />
      </div>
      <span className="mt-5 text-slate-500">→</span>
      <div className="min-w-0 flex-1">
        <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-slate-500">{bn ? "শেষ" : "To"}</p>
        <TimePicker12h value={to12h(end)} placeholder={bn ? "শেষ" : "To"} onChange={(v) => onEndChange(to24h(v))} />
      </div>
    </div>
  );
}
