"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bot, Headset } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { setHumanTakeoverAction } from "@/server/actions/inbox";

export function TakeoverSwitch({ conversationId, enabled }: { conversationId: string; enabled: boolean }) {
  const [checked, setChecked] = useState(enabled);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  // Keep in sync when the server state changes (auto-refresh, AI handoff).
  useEffect(() => {
    if (!pending) setChecked(enabled);
  }, [enabled, pending]);

  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
        checked ? "border-amber-400/30 bg-amber-400/10 text-amber-200" : "border-emerald-200 bg-emerald-50 text-emerald-700",
      )}
    >
      {checked ? <Headset className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
      {checked ? "Human takeover · AI paused" : "AI auto-reply on"}
      <Switch
        checked={checked}
        disabled={pending}
        aria-label="Human takeover"
        onCheckedChange={(next) => {
          setChecked(next);
          startTransition(async () => {
            const result = await setHumanTakeoverAction({ conversationId, enabled: next });
            if (result.ok) toast.success(result.message);
            else {
              setChecked(!next);
              toast.error(result.message);
            }
            router.refresh();
          });
        }}
      />
    </label>
  );
}
