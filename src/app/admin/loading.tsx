import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminOverviewLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading platform overview">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Skeleton className="h-9 w-44 rounded-lg" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="space-y-2.5 p-4">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-7 w-24" />
            <Skeleton className="h-3 w-36" />
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <Card key={i} className="space-y-3 p-5">
            <div className="flex items-center justify-between">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-7 w-20" />
            </div>
            {Array.from({ length: 3 }).map((__, j) => (
              <Skeleton key={j} className="h-14 w-full rounded-xl" />
            ))}
          </Card>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="space-y-3 p-5 xl:col-span-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-[250px] w-full rounded-xl" />
        </Card>
        <div className="grid gap-6">
          <Card className="space-y-3 p-5">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-[115px] w-full rounded-xl" />
          </Card>
          <Card className="space-y-3 p-5">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-[115px] w-full rounded-xl" />
          </Card>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="space-y-3 p-5">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-2 w-full rounded-full" />
            <Skeleton className="h-3.5 w-36" />
          </Card>
        ))}
      </div>
    </div>
  );
}
