import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminSupportLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading support chats">
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-10 w-64 rounded-2xl" />
        <Skeleton className="h-9 w-64" />
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="space-y-3 p-4 lg:col-span-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </Card>
        <Card className="flex h-[520px] flex-col justify-between p-4 lg:col-span-8">
          <Skeleton className="h-12 w-full rounded-xl" />
          <div className="space-y-3 py-4">
            <Skeleton className="h-12 w-2/3 rounded-2xl" />
            <Skeleton className="ml-auto h-14 w-1/2 rounded-2xl" />
            <Skeleton className="h-10 w-3/5 rounded-2xl" />
          </div>
          <Skeleton className="h-16 w-full rounded-xl" />
        </Card>
      </div>
    </div>
  );
}
