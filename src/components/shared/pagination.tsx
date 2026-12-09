import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Simple prev/next pagination that preserves the other query params. */
export function Pagination({
  page,
  pageSize,
  total,
  basePath,
  params,
}: {
  page: number;
  pageSize: number;
  total: number;
  basePath: string;
  params: Record<string, string | undefined>;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const href = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
    if (p > 1) q.set("page", String(p));
    return `${basePath}${q.size ? `?${q}` : ""}`;
  };
  return (
    <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-muted-foreground">
      <span>
        Page {page} of {pages} · {total.toLocaleString()} results
      </span>
      <div className="flex gap-2">
        <Button asChild variant="outline" size="sm" className={page <= 1 ? "pointer-events-none opacity-50" : ""}>
          <Link href={href(page - 1)} aria-disabled={page <= 1}>
            <ChevronLeft /> Prev
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm" className={page >= pages ? "pointer-events-none opacity-50" : ""}>
          <Link href={href(page + 1)} aria-disabled={page >= pages}>
            Next <ChevronRight />
          </Link>
        </Button>
      </div>
    </div>
  );
}
