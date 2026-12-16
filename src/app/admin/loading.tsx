import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Same shape as the overview: header with the period filter, 8 cards, charts left and alerts right. */
export default function AdminOverviewLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading platform overview">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-28 rounded-lg" />
          <Skeleton className="h-10 w-44 rounded-lg" />
        </div>
      </div>

      <div className="space-y-2.5 sm:space-y-6">
        {Array.from({ length: 2 }).map((_, row) => (
          <div key={row} className="grid grid-cols-2 gap-2.5 sm:grid-cols-2 sm:gap-6 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((__, i) => (
              <Card key={i} className="space-y-2.5 p-4">
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-7 w-24" />
                <Skeleton className="h-3 w-32 max-w-full" />
              </Card>
            ))}
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card className="space-y-3 p-5">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-[220px] w-full rounded-xl" />
          </Card>
          <Card className="space-y-3 p-5">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-[230px] w-full rounded-xl" />
          </Card>
          <div className="grid gap-6 sm:grid-cols-2">
            {Array.from({ length: 2 }).map((_, i) => (
              <Card key={i} className="space-y-3 p-5">
                <Skeleton className="h-5 w-28" />
                <Skeleton className="h-[130px] w-full rounded-xl" />
              </Card>
            ))}
          </div>
        </div>
        <div className="space-y-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="space-y-3 p-5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-7 w-16" />
              </div>
              <Skeleton className="h-14 w-full rounded-xl" />
              <Skeleton className="h-14 w-full rounded-xl" />
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
