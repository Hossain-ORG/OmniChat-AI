import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function ActivityLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading activity">
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-16" />
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-4 w-full max-w-96" />
      </div>
      <Skeleton className="h-10 w-full sm:w-44" />
      <Card className="space-y-3 p-4">
        {Array.from({ length: 9 }).map((_, i) => (
          <div key={i} className="grid grid-cols-2 items-center gap-4 border-b border-white/[0.05] pb-3 last:border-0 last:pb-0 md:grid-cols-4">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="hidden h-4 w-32 md:block" />
            <Skeleton className="hidden h-3.5 w-48 md:block" />
          </div>
        ))}
      </Card>
    </div>
  );
}
