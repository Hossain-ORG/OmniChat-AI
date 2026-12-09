"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Scrolls the message thread to the newest message when it changes. */
export function ThreadScroller({ children, watchKey }: { children: ReactNode; watchKey: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [watchKey]);
  return (
    <div ref={ref} className="scrollbar-thin flex-1 space-y-3 overflow-y-auto bg-gradient-to-b from-slate-50 to-slate-100/70 p-4">
      {children}
    </div>
  );
}
