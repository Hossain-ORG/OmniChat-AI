import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors the credits page: header + top-up button, 4 stat cards, 2 filters, full-width ledger table. */
export default function CreditsLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading credits">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="h-9 w-32 rounded-lg" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="flex items-start justify-between p-5">
            <div className="space-y-3">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-7 w-14" />
            </div>
            <Skeleton className="h-10 w-10 rounded-xl" />
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-11 w-52 rounded-lg" />
        <Skeleton className="h-11 w-52 rounded-lg" />
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 p-6">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-9 w-44 rounded-lg" />
        </div>
        <div className="flex items-center justify-between gap-4 border-y border-white/5 px-5 py-3">
          <Skeleton className="h-3.5 w-12" />
          <Skeleton className="h-3.5 w-12" />
          <Skeleton className="h-3.5 flex-1" />
          <Skeleton className="h-3.5 w-12" />
        </div>
        <div className="divide-y divide-white/5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between gap-6 px-5 py-4">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-4 w-8" />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
