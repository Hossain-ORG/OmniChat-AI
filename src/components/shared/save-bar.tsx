"use client";

import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Save bar for long forms: sticks to the bottom of the screen and, while there are unsaved changes,
 * says so and offers Discard. Also warns before the tab is closed with unsaved changes.
 * Render it inside the <form>; its Save button submits.
 */
export function SaveBar({
  dirty,
  saving,
  bn,
  onDiscard,
  saveLabel,
}: {
  dirty: boolean;
  saving: boolean;
  bn: boolean;
  onDiscard: () => void;
  saveLabel?: string;
}) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return (
    <div className="sticky bottom-3 z-30">
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-xl transition-colors",
          dirty ? "border-amber-400/30 bg-[#16131f]/95" : "border-white/[0.08] bg-[#0f1222]/90",
        )}
      >
        <p className="flex items-center gap-2 text-sm">
          <span className={cn("h-2 w-2 shrink-0 rounded-full", dirty ? "animate-pulse bg-amber-400" : "bg-emerald-400")} />
          <span className={dirty ? "font-medium text-amber-100" : "text-slate-400"}>
            {dirty
              ? bn
                ? "সেভ হয়নি এমন পরিবর্তন আছে"
                : "You have unsaved changes"
              : bn
                ? "সব পরিবর্তন সেভ করা আছে"
                : "All changes saved"}
          </span>
        </p>
        <div className="flex items-center gap-2">
          {dirty && (
            <Button type="button" variant="ghost" size="sm" onClick={onDiscard} disabled={saving}>
              {bn ? "বাতিল" : "Discard"}
            </Button>
          )}
          <Button type="submit" size="sm" disabled={saving || !dirty}>
            {saving && <Loader2 className="animate-spin" />}
            {saveLabel ?? (bn ? "সেভ করুন" : "Save settings")}
          </Button>
        </div>
      </div>
    </div>
  );
}
