"use client";

import { useId, useState } from "react";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";

/** FAQ accordion: one item open at a time, height animates smoothly (grid-rows 0fr → 1fr). */
export function FaqList({ items }: { items: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<number | null>(0);
  const baseId = useId();

  return (
    <div className="space-y-3">
      {items.map((f, i) => {
        const isOpen = open === i;
        const panelId = `${baseId}-panel-${i}`;
        return (
          <div
            key={f.q}
            data-reveal
            className={cn("hm-card rounded-2xl transition-colors duration-300", isOpen && "border-white/15 bg-white/[0.06]")}
          >
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => setOpen(isOpen ? null : i)}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-[15.5px] font-semibold text-white"
            >
              {f.q}
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 transition-all duration-300",
                  isOpen && "rotate-45 border-transparent bg-[#1f5bff]",
                )}
              >
                <Plus className="h-4 w-4" />
              </span>
            </button>
            <div
              id={panelId}
              role="region"
              className={cn(
                "grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
                isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
              )}
            >
              <div className="overflow-hidden">
                <p className="px-5 pb-5 text-[14.5px] leading-relaxed text-slate-400">{f.a}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
