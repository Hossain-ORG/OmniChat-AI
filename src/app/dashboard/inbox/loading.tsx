import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function InboxLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading inbox">
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-4 w-full max-w-72" />
      </div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Skeleton className="h-10 w-full max-w-xl rounded-2xl" />
        <Skeleton className="h-10 w-full lg:w-72" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[290px_1fr] xl:grid-cols-[290px_1fr_290px]">
        <Card className="overflow-hidden">
          <div className="grid grid-cols-4 gap-1 border-b border-white/[0.08] p-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full rounded-lg" />
            ))}
          </div>
          <div className="space-y-3 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="h-3 w-full max-w-44" />
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card className="hidden h-[520px] flex-col justify-between p-4 lg:flex">
          <div className="flex items-center justify-between border-b pb-3">
            <div className="flex items-center gap-3">
              <Skeleton className="h-9 w-9 rounded-full" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
            <Skeleton className="h-8 w-40 rounded-lg" />
          </div>
          <div className="space-y-3 py-4">
            <Skeleton className="h-12 w-2/3 rounded-2xl" />
            <Skeleton className="ml-auto h-14 w-3/5 rounded-2xl" />
            <Skeleton className="h-10 w-1/2 rounded-2xl" />
          </div>
          <Skeleton className="h-11 w-full rounded-xl" />
        </Card>
        <Card className="hidden space-y-3 p-4 xl:block">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </Card>
      </div>
    </div>
  );
}
