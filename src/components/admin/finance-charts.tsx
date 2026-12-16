"use client";

import { useState } from "react";
import { localDigits, type Lang } from "@/lib/i18n";
import { formatMoney } from "@/lib/utils";
import { CATEGORY_INFO, categoryLabel, type FinanceCategoryId } from "@/lib/finance-shared";

/** A bar's label: "2026-12" is a month, "2026-12-16" a day. */
function keyLabel(key: string, lang: Lang, long = false): string {
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  if (key.length === 7) {
    return new Date(`${key}-01T00:00:00Z`).toLocaleDateString(locale, { month: "short", ...(long ? { year: "numeric" } : {}), timeZone: "UTC" });
  }
  return new Date(`${key}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", ...(long ? { year: "numeric" } : {}), timeZone: "UTC" });
}

function compactMoney(v: number, lang: Lang): string {
  const abs = Math.abs(v);
  const text = abs >= 10_000_000 ? `${(abs / 10_000_000).toFixed(1)}Cr` : abs >= 100_000 ? `${(abs / 100_000).toFixed(1)}L` : abs >= 1000 ? `${(abs / 1000).toFixed(abs >= 10_000 ? 0 : 1)}k` : String(Math.round(abs));
  return localDigits(`${v < 0 ? "-" : ""}৳${text}`, lang);
}

const INCOME = "#22d3a6";
const EXPENSE = "#f43f5e";

/** Income vs spending per month or per day, as paired bars, with the profit of the hovered bar. */
export function MonthlyFinanceChart({
  keys: months,
  income,
  expense,
  lang,
  height = 220,
}: {
  /** YYYY-MM (months) or YYYY-MM-DD (days), oldest first. */
  keys: string[];
  income: number[];
  expense: number[];
  lang: Lang;
  height?: number;
}) {
  const bn = lang === "bn";
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...income, ...expense);
  const money = (v: number) => localDigits(formatMoney(v), lang);
  const shown = hover ?? months.length - 1;
  // About a dozen labels at most, always including the newest.
  const step = Math.max(1, Math.ceil(months.length / 12));
  const profit = (income[shown] ?? 0) - (expense[shown] ?? 0);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3 text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: INCOME }} /> {bn ? "আয়" : "Income"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: EXPENSE }} /> {bn ? "খরচ" : "Expense"}
          </span>
        </div>
        <p className="tabular-nums text-slate-400">
          <span className="text-slate-200">{keyLabel(months[shown], lang, true)}</span> · {bn ? "আয়" : "In"} {money(income[shown] ?? 0)} ·{" "}
          {bn ? "খরচ" : "Out"} {money(expense[shown] ?? 0)} ·{" "}
          <span className={profit >= 0 ? "text-emerald-300" : "text-rose-300"}>
            {profit >= 0 ? (bn ? "লাভ" : "Profit") : bn ? "লোকসান" : "Loss"} {money(Math.abs(profit))}
          </span>
        </p>
      </div>
      <div className="relative flex items-end gap-1 sm:gap-2" style={{ height }} onMouseLeave={() => setHover(null)}>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <div key={f} aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-dashed border-white/[0.06]" style={{ bottom: `${f * 100}%` }} />
        ))}
        <span className="pointer-events-none absolute -top-1 left-0 text-[10px] text-slate-500">{compactMoney(max, lang)}</span>
        {months.map((m, i) => (
          <button
            key={m}
            type="button"
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onClick={() => setHover(i)}
            aria-label={`${keyLabel(m, lang, true)}: ${bn ? "আয়" : "income"} ${money(income[i])}, ${bn ? "খরচ" : "expense"} ${money(expense[i])}`}
            className={`relative flex h-full min-w-0 flex-1 items-end justify-center gap-0.5 rounded-md pb-0 outline-none transition-colors focus-visible:ring-1 focus-visible:ring-ring ${shown === i ? "bg-white/[0.04]" : ""}`}
          >
            <span className="w-[38%] max-w-4 rounded-t-sm transition-all" style={{ height: `${(income[i] / max) * 100}%`, minHeight: income[i] ? 2 : 0, background: INCOME }} />
            <span className="w-[38%] max-w-4 rounded-t-sm transition-all" style={{ height: `${(expense[i] / max) * 100}%`, minHeight: expense[i] ? 2 : 0, background: EXPENSE }} />
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1 sm:gap-2">
        {months.map((m, i) => (
          <span key={m} className={`min-w-0 flex-1 overflow-visible whitespace-nowrap text-center text-[10px] ${shown === i ? "text-slate-200" : "text-slate-500"}`}>
            {i % step === (months.length - 1) % step ? keyLabel(m, lang) : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Spending split by category, largest first, as horizontal bars. */
export function CategoryBreakdown({
  items,
  lang,
}: {
  items: Array<{ category: FinanceCategoryId; amount: number; count: number }>;
  lang: Lang;
}) {
  const bn = lang === "bn";
  const total = items.reduce((a, b) => a + b.amount, 0);
  if (total === 0) {
    return (
      <p className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-muted-foreground">
        {bn ? "এই সময়ে কোনো খরচ লেখা নেই।" : "No spending recorded in this period."}
      </p>
    );
  }
  return (
    <div className="space-y-3">
      {items.map((c) => {
        const pct = (c.amount / total) * 100;
        return (
          <div key={c.category}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
              <span className="truncate text-slate-200">{categoryLabel(c.category, bn)}</span>
              <span className="shrink-0 tabular-nums text-slate-400">
                <span className="font-medium text-white">{localDigits(formatMoney(c.amount), lang)}</span> · {localDigits(pct.toFixed(pct < 10 ? 1 : 0), lang)}%
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
              <div className="h-full rounded-full" style={{ width: `${Math.max(2, pct)}%`, background: CATEGORY_INFO[c.category].color }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
