"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { doneTopLoader, startTopLoader } from "@/components/shared/top-loader";
import { cn } from "@/lib/utils";
import type { Lang } from "@/lib/i18n";

export interface FilterDef {
  key: string;
  label: string;
  allLabel?: string;
  options: Array<{ value: string; label: string }>;
}

/** Search box + select filters kept in the URL query string (server components read them). */
export function UrlFilters({
  filters = [],
  searchKey,
  searchPlaceholder,
  lang = "en",
  className,
}: {
  filters?: FilterDef[];
  searchKey?: string;
  searchPlaceholder?: string;
  lang?: Lang;
  className?: string;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState(searchKey ? (params.get(searchKey) ?? "") : "");

  const push = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v === null || v === "" || v === "ALL") next.delete(k);
      else next.set(k, v);
    }
    next.delete("page");
    startTopLoader();
    startTransition(() => router.push(`${pathname}${next.size ? `?${next}` : ""}`));
  };

  useEffect(() => {
    if (!pending) doneTopLoader();
  }, [pending, params]);

  useEffect(() => {
    if (!searchKey) return;
    const current = params.get(searchKey) ?? "";
    if (query.trim() === current) return;
    const t = window.setTimeout(() => push({ [searchKey]: query.trim() }), 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const active = filters.some((f) => params.get(f.key)) || (searchKey ? Boolean(params.get(searchKey)) : false);

  return (
    <div className={cn("mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center", className)}>
      {searchKey && (
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={searchPlaceholder} className="pl-9" aria-label="Search" maxLength={100} />
        </div>
      )}
      {filters.map((f) => (
        <Select key={f.key} value={params.get(f.key) ?? "ALL"} onValueChange={(v) => push({ [f.key]: v })}>
          <SelectTrigger className="sm:w-44" aria-label={f.label}>
            <SelectValue placeholder={f.label} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">{f.allLabel ?? (bn ? `সব ${f.label}` : `All ${f.label.toLowerCase()}`)}</SelectItem>
            {f.options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ))}
      {active && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setQuery("");
            startTopLoader();
            startTransition(() => router.push(pathname));
          }}
        >
          <X /> {bn ? "রিসেট" : "Reset"}
        </Button>
      )}
      {pending && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
    </div>
  );
}
