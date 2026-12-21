"use client";

import { Fragment, useState, type ReactNode } from "react";
import { ReceiptText } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { localDigits } from "@/lib/i18n";
import { cn, formatNumber } from "@/lib/utils";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TABLE_PAGE_SIZE as PAGE_SIZE } from "@/lib/pagination";

type Show = "all" | "topups" | "unfinished";
export type PaymentHistoryRow = { key: string; kind: "topup" | "order"; node: ReactNode };

/**
 * The top-up page's one payment list: top-ups and unfinished checkouts together, newest first.
 * Filtering and paging happen right here in the browser (the rows are already loaded), so switching
 * tabs or pages is instant and never waits on the server.
 */
export function PaymentHistoryList({
  rows,
  lang,
  initialShow,
}: {
  rows: PaymentHistoryRow[];
  lang: Lang;
  /** From ?show= (a reload or a shared link keeps the tab). */
  initialShow?: string;
}) {
  const bn = lang === "bn";
  const [show, setShow] = useState<Show>(
    initialShow === "topups" || initialShow === "unfinished" ? initialShow : "all",
  );
  const [page, setPage] = useState(1);
  const n = (v: number) => localDigits(formatNumber(v), lang);

  const topups = rows.filter((r) => r.kind === "topup").length;
  const tabs: Array<{ key: Show; label: string; count: number }> = [
    { key: "all", label: bn ? "সব" : "All", count: rows.length },
    { key: "topups", label: bn ? "টপ-আপ" : "Top-ups", count: topups },
    { key: "unfinished", label: bn ? "অসম্পূর্ণ" : "Unfinished", count: rows.length - topups },
  ];
  const shown = show === "all" ? rows : rows.filter((r) => (show === "topups" ? r.kind === "topup" : r.kind === "order"));
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const pageRows = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  function pick(next: Show) {
    setShow(next);
    setPage(1);
    // Keep the choice in the address so a reload opens the same tab (no navigation, nothing to load).
    const url = new URL(window.location.href);
    if (next === "all") url.searchParams.delete("show");
    else url.searchParams.set("show", next);
    window.history.replaceState(window.history.state, "", url);
  }

  return (
    <>
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between sm:space-y-0">
        <div className="space-y-1.5">
          <CardTitle>{bn ? "পেমেন্ট হিস্ট্রি" : "Payment history"}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {bn
              ? "সব টপ-আপ আর শেষ না হওয়া পেমেন্ট, নতুনগুলো আগে। টাকা পাঠিয়েও ক্রেডিট না পেলে আবার না পাঠিয়ে \"আবার চেক করুন\" চাপুন।"
              : "All top-ups and unfinished payments, newest first. Sent money but got no credits? Press \"Check again\" instead of paying twice."}
          </p>
        </div>
        <div className="flex shrink-0 gap-1 self-start rounded-xl border border-white/[0.07] bg-white/[0.02] p-1" role="tablist">
          {tabs.map((tab) => {
            const on = show === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => pick(tab.key)}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  on ? "bg-[#0a7cff] text-white" : "text-muted-foreground hover:bg-white/[0.06] hover:text-white",
                )}
              >
                {tab.label}
                <span className={cn("rounded-full px-1.5 text-[10px] leading-4", on ? "bg-white/20" : "bg-white/[0.08]")}>
                  {n(tab.count)}
                </span>
              </button>
            );
          })}
        </div>
      </CardHeader>

      {pageRows.length === 0 ? (
        <CardContent>
          <EmptyState
            icon={<ReceiptText />}
            title={
              show === "unfinished"
                ? bn
                  ? "কোনো অসম্পূর্ণ পেমেন্ট নেই"
                  : "No unfinished payments"
                : bn
                  ? "এখনো কোনো টপ-আপ নেই"
                  : "No top-ups yet"
            }
            description={
              show === "unfinished" ? undefined : bn ? "ক্রেডিট কিনলে প্রতিটা পেমেন্ট এখানে দেখা যাবে।" : "Every credit purchase shows up here."
            }
          />
        </CardContent>
      ) : (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{bn ? "সময়" : "When"}</TableHead>
                  <TableHead>{bn ? "প্যাকেজ / TrxID" : "Package / TrxID"}</TableHead>
                  <TableHead className="text-right">{bn ? "টাকা / ক্রেডিট" : "Amount / Credits"}</TableHead>
                  <TableHead>{bn ? "স্ট্যাটাস" : "Status"}</TableHead>
                  <TableHead className="text-right">{bn ? "অ্যাকশন" : "Action"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((r) => (
                  <Fragment key={r.key}>{r.node}</Fragment>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination lang={lang} page={current} pageSize={PAGE_SIZE} total={shown.length} onPageChange={setPage} />
        </>
      )}
    </>
  );
}
