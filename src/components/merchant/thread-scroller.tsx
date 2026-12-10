"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useInboxOptimistic } from "@/components/merchant/inbox-optimistic-context";

/** Scrolls the message thread to the newest message when it changes. */
export function ThreadScroller({ children, watchKey }: { children: ReactNode; watchKey: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const opt = useInboxOptimistic();
  const pendingLen = opt?.pending.length ?? 0;

  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [watchKey, pendingLen]);

  return (
    <div ref={ref} className="scrollbar-thin flex-1 space-y-3 overflow-y-auto bg-[#090c15] bg-[radial-gradient(ellipse_at_top,rgba(79,70,229,0.06),transparent_60%)] p-4">
      {children}
    </div>
  );
}
