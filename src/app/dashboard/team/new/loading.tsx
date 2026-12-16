import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Shared by "add moderator" and "edit access": header + the permission editor form. */
export default function MemberFormLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-5" aria-busy="true" aria-label="Loading form">
      <Skeleton className="h-8 w-24" />
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-16" />
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-full max-w-96" />
      </div>
      <Card className="space-y-4 p-6">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-10 w-full max-w-md" />
      </Card>
      <Card className="space-y-3 p-6">
        <Skeleton className="h-5 w-40" />
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.06] p-3">
            <div className="flex items-center gap-3">
              <Skeleton className="h-8 w-8 rounded-lg" />
              <Skeleton className="h-4 w-36" />
            </div>
            <Skeleton className="h-8 w-40 rounded-lg" />
          </div>
        ))}
      </Card>
      <div className="flex justify-end">
        <Skeleton className="h-10 w-32 rounded-xl" />
      </div>
    </div>
  );
}
