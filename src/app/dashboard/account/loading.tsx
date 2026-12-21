import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Header, photo banner, the tab bar and the two Profile cards (also used by /admin/account). */
export default function AccountLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading account">
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-20" />
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-64" />
      </div>
      <div className="flex items-center gap-4 rounded-2xl border border-white/[0.07] p-5">
        <Skeleton className="h-16 w-16 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-56" />
        </div>
      </div>
      <Skeleton className="h-10 w-full max-w-xl" />
      <div className="grid gap-6 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <Card key={i} className="space-y-4 p-6">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-9 w-28" />
          </Card>
        ))}
      </div>
    </div>
  );
}
