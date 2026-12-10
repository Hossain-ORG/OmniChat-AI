import Link from "next/link";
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

/** Pagination with Prev/Next and clickable page numbers, preserving other query params. */
export function Pagination({
  page,
  pageSize,
  total,
  basePath,
  params,
  pageParam = "page",
  lang = "en",
}: {
  page: number;
  pageSize: number;
  total: number;
  basePath: string;
  params: Record<string, string | undefined>;
  pageParam?: string;
  lang?: Lang;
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
  const n = (v: number) => localDigits(formatNumber(v), lang);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] px-4 py-3 text-sm text-muted-foreground">
      <span>
        {bn
          ? `পৃষ্ঠা ${n(currentPage)} / ${n(pages)} · মোট ${n(total)}টি`
          : `Page ${n(currentPage)} of ${n(pages)} · ${n(total)} results`}
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button asChild variant="outline" size="sm" className={currentPage <= 1 ? "pointer-events-none opacity-50" : ""}>
          <Link href={href(currentPage - 1)} aria-disabled={currentPage <= 1}>
            <ChevronLeft className="h-4 w-4" /> {bn ? "আগের" : "Prev"}
          </Link>
        </Button>

        {pageItems.map((item, idx) =>
          item === "ellipsis" ? (
            <span key={`e-${idx}`} className="px-1.5 text-xs text-muted-foreground">
              …
            </span>
          ) : (
            <Button
              key={item}
              asChild
              variant={item === currentPage ? "default" : "outline"}
              size="sm"
              className={cn("min-w-8 px-2.5 tabular-nums", item === currentPage && "pointer-events-none")}
            >
              <Link href={href(item)} aria-current={item === currentPage ? "page" : undefined}>
                {localDigits(item, lang)}
              </Link>
            </Button>
          ),
        )}

        <Button asChild variant="outline" size="sm" className={currentPage >= pages ? "pointer-events-none opacity-50" : ""}>
          <Link href={href(currentPage + 1)} aria-disabled={currentPage >= pages}>
            {bn ? "পরের" : "Next"} <ChevronRight className="h-4 w-4" />
          </Link>
        </Button>
      </div>
    </div>
  );
}
