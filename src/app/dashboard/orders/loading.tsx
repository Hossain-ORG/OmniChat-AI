import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function OrdersLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading orders">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="h-7 w-36" />
          <Skeleton className="h-4 w-full max-w-80" />
        </div>
        <Skeleton className="h-10 w-32 rounded-xl" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="space-y-2 p-4">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-7 w-20" />
            <Skeleton className="h-3 w-24" />
          </Card>
        ))}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Skeleton className="h-10 w-full sm:w-72" />
        <Skeleton className="h-10 w-full sm:w-44" />
        <Skeleton className="h-10 w-full sm:w-44" />
        <Skeleton className="h-10 w-full sm:w-44" />
      </div>
      <Card className="space-y-3 p-4">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="grid grid-cols-2 items-center gap-4 border-b border-white/[0.05] pb-3 last:border-0 last:pb-0 sm:grid-cols-4 lg:grid-cols-6">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-28" />
            <Skeleton className="hidden h-4 w-20 sm:block" />
            <Skeleton className="hidden h-6 w-24 rounded-full sm:block" />
            <Skeleton className="hidden h-8 w-28 rounded-md lg:block" />
            <Skeleton className="ml-auto hidden h-8 w-8 rounded-lg lg:block" />
          </div>
        ))}
      </Card>
    </div>
  );
}
