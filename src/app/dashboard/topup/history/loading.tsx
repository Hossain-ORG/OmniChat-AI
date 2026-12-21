import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function TopupHistoryLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading top-up history">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="h-7 w-44" />
          <Skeleton className="h-4 w-full max-w-72" />
        </div>
        <Skeleton className="h-9 w-36 rounded-xl" />
      </div>
      <Card className="space-y-3 p-5">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="grid grid-cols-2 items-center gap-4 border-b border-white/[0.05] pb-3 last:border-0 last:pb-0 sm:grid-cols-6">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="hidden h-4 w-24 sm:block" />
            <Skeleton className="hidden h-4 w-16 sm:block" />
            <Skeleton className="hidden h-6 w-20 rounded-full sm:block" />
            <Skeleton className="ml-auto hidden h-8 w-20 rounded-lg sm:block" />
          </div>
        ))}
      </Card>
    </div>
  );
}
