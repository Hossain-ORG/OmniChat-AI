"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { localDigits, type Lang } from "@/lib/i18n";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const WEEKDAYS_BN = ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র", "শনি"];
const MONTHS_BN = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function parseIsoDate(raw: string): Date | null {
  const m = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(y, mo, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo || dt.getDate() !== d) return null;
  return dt;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function DatePicker({
  value,
  onChange,
  placeholder,
  className,
  lang = "en",
  min,
  max,
  clearable = false,
}: {
  value: string;
  onChange: (next: string) => void;
  /** Defaults to "Pick a date" / "তারিখ বেছে নিন". */
  placeholder?: string;
  className?: string;
  /** Bangla month and day names and digits when "bn"; English by default. */
  lang?: Lang;
  /** Earliest pickable day (YYYY-MM-DD); earlier days are disabled. */
  min?: string;
  /** Latest pickable day (YYYY-MM-DD); later days, months and years are disabled. */
  max?: string;
  /** Shows an × button that empties the field. */
  clearable?: boolean;
}) {
  const bn = lang === "bn";
  const shownPlaceholder = placeholder ?? (bn ? "তারিখ বেছে নিন" : "Pick a date");
  const monthNames = bn ? MONTHS_BN : MONTHS.map((m) => m.slice(0, 3));
  const num = (v: number) => (bn ? localDigits(v, "bn") : String(v));
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  const selected = useMemo(() => parseIsoDate(value), [value]);
  const [viewDate, setViewDate] = useState<Date>(() => selected ?? new Date());

  useEffect(() => {
    if (selected) setViewDate(selected);
  }, [selected]);

  useEffect(() => {
    if (!open) return;

    function updatePosition() {
      const btn = triggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const popupH = 310;
      const popupW = 280;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top = spaceBelow < popupH && rect.top > popupH ? rect.top - popupH - 6 : rect.bottom + 6;
      const left = Math.min(rect.left, Math.max(8, window.innerWidth - popupW - 8));
      setCoords({ top, left });
    }

    updatePosition();

    function onDocClick(e: MouseEvent) {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popupRef.current?.contains(target)) return;
      setOpen(false);
    }

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("mousedown", onDocClick);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("mousedown", onDocClick);
    };
  }, [open]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const currentYear = new Date().getFullYear();
  const minYear = min ? Number(min.slice(0, 4)) : null;
  const maxYear = max ? Number(max.slice(0, 4)) : null;
  const yearOptions = useMemo(() => {
    let start = Math.min(currentYear - 2, year);
    let end = Math.max(currentYear + 5, year);
    if (minYear !== null) start = Math.max(start, Math.min(minYear, year));
    if (maxYear !== null) end = Math.min(end, Math.max(maxYear, year));
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  }, [currentYear, year, minYear, maxYear]);
  const monthKey = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, "0")}`;
  const monthOutOfRange = (y: number, m: number) =>
    Boolean((min && monthKey(y, m) < min.slice(0, 7)) || (max && monthKey(y, m) > max.slice(0, 7)));
  const prevDisabled = Boolean(min && monthKey(year, month) <= min.slice(0, 7));
  const nextDisabled = Boolean(max && monthKey(year, month) >= max.slice(0, 7));

  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayIso = toIsoDate(new Date());

  const cells: Array<number | null> = [
    ...Array.from({ length: firstDayOfMonth }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const displayLabel = selected
    ? bn
      ? `${num(selected.getDate())} ${MONTHS_BN[selected.getMonth()]}, ${num(selected.getFullYear())}`
      : `${selected.getDate()} ${MONTHS[selected.getMonth()].slice(0, 3)}, ${selected.getFullYear()}`
    : value?.trim() || "";

  return (
    <div className={cn("relative w-full", className)}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-input bg-white/[0.03] px-3 py-2 text-sm shadow-soft transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20",
          displayLabel ? "text-slate-100" : "text-muted-foreground/70",
        )}
      >
        <span className="truncate">{displayLabel || shownPlaceholder}</span>
        <CalendarIcon className={cn("h-4 w-4 shrink-0 text-muted-foreground", clearable && value && "invisible")} />
      </button>
      {clearable && value && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-white/[0.08] hover:text-white"
          aria-label={bn ? "তারিখ মুছুন" : "Clear date"}
        >
          <X className="h-4 w-4" />
        </button>
      )}

      {open &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popupRef}
            style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
            className="pointer-events-auto fixed z-[100] w-[280px] rounded-xl border border-white/15 bg-[#0d111d] p-3 shadow-2xl"
          >
            <div className="mb-2.5 flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => setViewDate(new Date(year, month - 1, 1))}
                disabled={prevDisabled}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/10 text-slate-300 hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                aria-label={bn ? "আগের মাস" : "Previous month"}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="flex flex-1 items-center justify-center gap-1">
                <select
                  value={month}
                  onChange={(e) => setViewDate(new Date(year, Number(e.target.value), 1))}
                  className="h-7 rounded-md border border-white/10 bg-[#151b2c] px-1.5 text-xs font-medium text-white outline-none focus:border-primary"
                  aria-label={bn ? "মাস বেছে নিন" : "Select month"}
                >
                  {monthNames.map((m, idx) => (
                    <option key={m} value={idx} disabled={monthOutOfRange(year, idx)}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  value={year}
                  onChange={(e) => {
                    // Keep the month inside the allowed range when the year changes.
                    const y = Number(e.target.value);
                    let m = month;
                    if (max && monthKey(y, m) > max.slice(0, 7)) m = Number(max.slice(5, 7)) - 1;
                    if (min && monthKey(y, m) < min.slice(0, 7)) m = Number(min.slice(5, 7)) - 1;
                    setViewDate(new Date(y, m, 1));
                  }}
                  className="h-7 rounded-md border border-white/10 bg-[#151b2c] px-1.5 text-xs font-medium text-white outline-none focus:border-primary"
                  aria-label={bn ? "বছর বেছে নিন" : "Select year"}
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {num(y)}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => setViewDate(new Date(year, month + 1, 1))}
                disabled={nextDisabled}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/10 text-slate-300 hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                aria-label={bn ? "পরের মাস" : "Next month"}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
              {(bn ? WEEKDAYS_BN : WEEKDAYS).map((w) => (
                <div key={w} className="py-1">
                  {w}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-xs">
              {cells.map((day, idx) => {
                if (!day) return <div key={`empty-${idx}`} />;
                const iso = toIsoDate(new Date(year, month, day));
                const isSelected = value === iso;
                const isToday = iso === todayIso;
                const isDisabled = Boolean((min && iso < min) || (max && iso > max));
                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => {
                      onChange(iso);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent",
                      isSelected
                        ? "bg-primary font-semibold text-primary-foreground"
                        : isToday
                          ? "border border-primary/50 text-white hover:bg-white/[0.08]"
                          : "text-slate-200 hover:bg-white/[0.08]",
                    )}
                  >
                    {num(day)}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
