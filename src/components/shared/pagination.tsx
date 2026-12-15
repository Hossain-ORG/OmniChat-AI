import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { localDigits, type Lang } from "@/lib/i18n";
import { cn, formatNumber } from "@/lib/utils";

function buildPageWindow(current: number, totalPages: number): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const items: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);

  if (start > 2) items.push("ellipsis");
  for (let p = start; p <= end; p++) items.push(p);
  if (end < totalPages - 1) items.push("ellipsis");
  items.push(totalPages);
  return items;
}

/** Phone-width window: at most 5 slots (numbers + "…"), so the bar always stays on one line at 360px. */
function buildCompactPageWindow(current: number, totalPages: number): Array<number | "ellipsis"> {
  if (totalPages <= 5) return Array.from({ length: totalPages }, (_, i) => i + 1);
  if (current <= 3) return [1, 2, 3, "ellipsis", totalPages];
  if (current >= totalPages - 2) return [1, "ellipsis", totalPages - 2, totalPages - 1, totalPages];
  return [1, "ellipsis", current, "ellipsis", totalPages];
}

/**
 * The one pagination bar for every table and list: page numbers with "…", Prev/Next, and a
 * "Page x of y" summary. Change it here to change it everywhere. Two modes:
 * - links (server pages): pass `basePath` + `params`; other query params are kept.
 * - buttons (client-side lists): pass `onPageChange`.
 */
export function Pagination({
  page,
  pageSize,
  total,
  basePath = "",
  params = {},
  pageParam = "page",
  onPageChange,
  lang = "en",
  className,
}: {
  page: number;
  pageSize: number;
  total: number;
  basePath?: string;
  params?: Record<string, string | undefined>;
  pageParam?: string;
  onPageChange?: (page: number) => void;
  lang?: Lang;
  className?: string;
}) {
  const bn = lang === "bn";
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;

  const currentPage = Math.min(Math.max(1, page), pages);
  const href = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
    if (p > 1) q.set(pageParam, String(p));
    return `${basePath}${q.size ? `?${q}` : ""}`;
  };

  const pageItems = buildPageWindow(currentPage, pages);
  const compactItems = buildCompactPageWindow(currentPage, pages);
  const n = (v: number) => localDigits(formatNumber(v), lang);

  /** One button: a Link in link mode, a plain button in callback mode. */
  const pageButton = (
    key: string | number,
    opts: { target: number; disabled?: boolean; active?: boolean; label?: string; className: string },
    children: ReactNode,
  ) => {
    const cls = cn(opts.className, (opts.disabled || opts.active) && "pointer-events-none", opts.disabled && "opacity-50");
    const variant = opts.active ? "default" : "outline";
    if (onPageChange) {
      return (
        <Button
          key={key}
          type="button"
          variant={variant}
          size="sm"
          className={cls}
          disabled={opts.disabled}
          aria-label={opts.label}
          aria-current={opts.active ? "page" : undefined}
          onClick={() => onPageChange(opts.target)}
        >
          {children}
        </Button>
      );
    }
    return (
      <Button key={key} asChild variant={variant} size="sm" className={cls}>
        <Link
          href={href(opts.target)}
          aria-disabled={opts.disabled}
          aria-label={opts.label}
          aria-current={opts.active ? "page" : undefined}
        >
          {children}
        </Link>
      </Button>
    );
  };

  return (
    <div
      className={cn(
        "flex flex-col items-center gap-2 border-t border-white/[0.08] px-3 py-3 text-xs text-muted-foreground sm:flex-row sm:justify-between sm:gap-3 sm:px-4 sm:text-sm",
        className,
      )}
    >
      <span className="text-center sm:text-left">
        {bn
          ? `পৃষ্ঠা ${n(currentPage)} / ${n(pages)} · মোট ${n(total)}টি`
          : `Page ${n(currentPage)} of ${n(pages)} · ${n(total)} results`}
      </span>
      <div className="flex flex-nowrap items-center justify-center gap-1 sm:gap-1.5">
        {pageButton(
          "prev",
          { target: currentPage - 1, disabled: currentPage <= 1, label: bn ? "আগের পৃষ্ঠা" : "Previous page", className: "px-2 sm:px-3" },
          <>
            <ChevronLeft className="h-4 w-4" /> <span className="hidden sm:inline">{bn ? "আগের" : "Prev"}</span>
          </>,
        )}

        {/* Same buttons, two windows: compact on phones, wider from `sm` up. */}
        {(
          [
            ["m", compactItems, "contents sm:hidden"],
            ["d", pageItems, "hidden sm:contents"],
          ] as const
        ).map(([prefix, items, wrapClass]) => (
          <div key={prefix} className={wrapClass}>
            {items.map((item, idx) =>
              item === "ellipsis" ? (
                <span key={`${prefix}-e-${idx}`} className="px-0.5 text-xs text-muted-foreground sm:px-1">
                  …
                </span>
              ) : (
                pageButton(
                  `${prefix}-${item}`,
                  { target: item, active: item === currentPage, className: "min-w-8 px-2 tabular-nums sm:px-2.5" },
                  localDigits(item, lang),
                )
              ),
            )}
          </div>
        ))}

        {pageButton(
          "next",
          { target: currentPage + 1, disabled: currentPage >= pages, label: bn ? "পরের পৃষ্ঠা" : "Next page", className: "px-2 sm:px-3" },
          <>
            <span className="hidden sm:inline">{bn ? "পরের" : "Next"}</span> <ChevronRight className="h-4 w-4" />
          </>,
        )}
      </div>
    </div>
  );
}
