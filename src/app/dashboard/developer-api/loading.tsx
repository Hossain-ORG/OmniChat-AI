import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function DeveloperApiLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading developer API">
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-4 w-full max-w-96" />
      </div>
      <Card className="space-y-3 p-6">
        <Skeleton className="h-5 w-52" />
        <Skeleton className="h-4 w-full max-w-xl" />
        <Skeleton className="h-14 w-full rounded-xl" />
      </Card>
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="space-y-2 p-4">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-7 w-16" />
          </Card>
        ))}
      </div>
      <Card className="space-y-4 p-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-9 w-36 rounded-xl" />
        </div>
        <Skeleton className="h-24 w-full rounded-xl" />
      </Card>
      <Card className="space-y-4 p-6">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </Card>
    </div>
  );
}
