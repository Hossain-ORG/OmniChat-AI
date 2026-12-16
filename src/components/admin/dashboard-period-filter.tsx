"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { localDigits, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { DashView } from "@/lib/dashboard-period";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DatePicker } from "@/components/shared/date-picker";
import { doneTopLoader, startTopLoader } from "@/components/shared/top-loader";

const VIEWS: Array<{ value: DashView; bn: string; en: string }> = [
  { value: "all", bn: "সব", en: "All" },
  { value: "day", bn: "দিন", en: "Day" },
  { value: "month", bn: "মাস", en: "Month" },
  { value: "year", bn: "বছর", en: "Year" },
];

const FIRST_YEAR = 2020;

const triggerClass =
  "flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-input bg-white/[0.03] px-3 py-2 text-sm text-slate-100 shadow-soft transition-colors hover:bg-white/[0.06] focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20";
const cellClass = "rounded-md px-2 py-2 text-xs font-medium transition";

function monthName(month: number, lang: Lang, long = false): string {
  return new Date(Date.UTC(2026, month, 1)).toLocaleDateString(lang === "bn" ? "bn-BD" : "en-US", { month: long ? "long" : "short", timeZone: "UTC" });
}

/** YYYY-MM: a year with ‹ › and its twelve months; months after `max` can't be picked. */
function MonthPicker({ value, max, lang, onChange }: { value: string; max: string; lang: Lang; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number(value.slice(0, 4)));
  const maxYear = Number(max.slice(0, 4));
  useEffect(() => {
    if (open) setYear(Number(value.slice(0, 4)));
  }, [open, value]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={triggerClass}>
          <span className="truncate">
            {monthName(Number(value.slice(5, 7)) - 1, lang, true)} {localDigits(value.slice(0, 4), lang)}
          </span>
          <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 border-white/15 bg-[#0d111d] p-3">
        <div className="mb-2.5 flex items-center justify-between">
          <button
            type="button"
            disabled={year <= FIRST_YEAR}
            onClick={() => setYear((y) => y - 1)}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 text-slate-300 hover:bg-white/[0.06] disabled:opacity-30"
            aria-label={lang === "bn" ? "আগের বছর" : "Previous year"}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="h-8 rounded-md border border-white/10 bg-[#151b2c] px-2 text-sm font-semibold text-white outline-none focus:border-primary"
            aria-label={lang === "bn" ? "বছর বেছে নিন" : "Choose a year"}
          >
            {Array.from({ length: maxYear - FIRST_YEAR + 1 }, (_, i) => maxYear - i).map((y) => (
              <option key={y} value={y}>
                {localDigits(y, lang)}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={year >= maxYear}
            onClick={() => setYear((y) => y + 1)}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 text-slate-300 hover:bg-white/[0.06] disabled:opacity-30"
            aria-label={lang === "bn" ? "পরের বছর" : "Next year"}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {Array.from({ length: 12 }, (_, i) => {
            const key = `${year}-${String(i + 1).padStart(2, "0")}`;
            const future = key > max;
            return (
              <button
                key={key}
                type="button"
                disabled={future}
                onClick={() => {
                  onChange(key);
                  setOpen(false);
                }}
                className={cn(
                  cellClass,
                  key === value ? "bg-primary text-white" : "text-slate-200 hover:bg-white/[0.08]",
                  key === max && key !== value && "ring-1 ring-primary/50",
                  future && "cursor-not-allowed opacity-30 hover:bg-transparent",
                )}
              >
                {monthName(i, lang)}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** YYYY: every year from the first one to this one. */
function YearPicker({ value, max, lang, onChange }: { value: string; max: string; lang: Lang; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const years = Array.from({ length: Number(max) - FIRST_YEAR + 1 }, (_, i) => String(Number(max) - i));
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={triggerClass}>
          <span>{localDigits(value, lang)}</span>
          <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 border-white/15 bg-[#0d111d] p-3">
        <div className="grid max-h-56 grid-cols-3 gap-1.5 overflow-y-auto">
          {years.map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => {
                onChange(y);
                setOpen(false);
              }}
              className={cn(cellClass, y === value ? "bg-primary text-white" : "text-slate-200 hover:bg-white/[0.08]")}
            >
              {localDigits(y, lang)}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * The overview's period filter: a dropdown for all / day / month / year, and next to it a
 * picker for which day, month or year. Kept in the URL (`view`, `at`); month is the default.
 */
export function DashboardPeriodFilter({
  view,
  at,
  today,
  lang,
  basePath = "/admin",
}: {
  view: DashView;
  at: string;
  today: string;
  lang: Lang;
  /** The page the filter reloads: the super admin overview or the merchant dashboard. */
  basePath?: string;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!pending) doneTopLoader();
  }, [pending]);

  const go = (v: DashView, nextAt?: string) => {
    const q = new URLSearchParams();
    if (v !== "month") q.set("view", v);
    if (nextAt) q.set("at", nextAt);
    startTopLoader();
    startTransition(() => router.push(`${basePath}${q.size ? `?${q}` : ""}`));
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={view} onValueChange={(v) => go(v as DashView)}>
        <SelectTrigger className="h-10 w-28" aria-label={bn ? "সময়" : "Period"}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {VIEWS.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {bn ? o.bn : o.en}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {view === "day" && (
        <div className="w-44">
          <DatePicker value={at} onChange={(d) => d && go("day", d > today ? today : d)} placeholder={bn ? "তারিখ" : "Date"} lang={lang} min={`${FIRST_YEAR}-01-01`} max={today} />
        </div>
      )}
      {view === "month" && (
        <div className="w-44">
          <MonthPicker value={at} max={today.slice(0, 7)} lang={lang} onChange={(m) => go("month", m)} />
        </div>
      )}
      {view === "year" && (
        <div className="w-32">
          <YearPicker value={at} max={today.slice(0, 4)} lang={lang} onChange={(y) => go("year", y)} />
        </div>
      )}
      {pending && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
    </div>
  );
}
