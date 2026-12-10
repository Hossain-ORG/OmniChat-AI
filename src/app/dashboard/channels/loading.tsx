import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function ChannelsLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading channels">
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-20" />
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-full max-w-80" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="space-y-2 p-4">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-7 w-14" />
            <Skeleton className="h-3 w-24" />
          </Card>
        ))}
      </div>
      <Card className="space-y-4 p-6">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-6 w-full max-w-72" />
        <Skeleton className="h-4 w-full max-w-96" />
        <Skeleton className="h-11 w-52 rounded-lg" />
      </Card>
      <Card className="space-y-3 p-5">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-36 sm:w-40" />
                <Skeleton className="h-3 w-24 sm:w-28" />
              </div>
            </div>
            <Skeleton className="h-8 w-36 sm:w-44" />
          </div>
        ))}
      </Card>
    </div>
  );
}
