"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bot, Headset, Loader2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { withTopLoader } from "@/components/shared/top-loader";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { setHumanTakeoverAction } from "@/server/actions/inbox";

export function TakeoverSwitch({
  conversationId,
  enabled,
  lang = "en",
  readOnly = false,
}: {
  conversationId: string;
  enabled: boolean;
  lang?: Lang;
  /** View-only inbox access: shows the state, can't change it. */
  readOnly?: boolean;
}) {
  const bn = lang === "bn";
  // `enabled` prop represents humanTakeover/AI-paused; the switch represents AI auto-reply ON/OFF.
  const [aiActive, setAiActive] = useState(!enabled);
  const [confirmAiNext, setConfirmAiNext] = useState<boolean | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  // Keep in sync when the server state changes (auto-refresh, AI handoff).
  useEffect(() => {
    if (!pending) setAiActive(!enabled);
  }, [enabled, pending]);

  function confirmChange() {
    if (confirmAiNext === null) return;
    const nextAi = confirmAiNext;
    setAiActive(nextAi);
    startTransition(async () => {
      const result = await withTopLoader(() => setHumanTakeoverAction({ conversationId, enabled: !nextAi }));
      if (result.ok) toast.success(result.message);
      else {
        setAiActive(!nextAi);
        toast.error(result.message);
      }
      setConfirmAiNext(null);
      router.refresh();
    });
  }

  return (
    <>
      <label
        className={cn(
          "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
          aiActive
            ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
            : "border-amber-400/30 bg-amber-500/15 text-amber-200",
        )}
      >
        {aiActive ? <Bot className="h-3.5 w-3.5" /> : <Headset className="h-3.5 w-3.5" />}
        {aiActive ? (bn ? "AI অটো-রিপ্লাই চালু" : "Auto-reply on") : bn ? "AI অটো-রিপ্লাই বন্ধ" : "Auto-reply off"}
        <Switch
          checked={aiActive}
          disabled={pending || readOnly}
          aria-label={bn ? "AI অটো-রিপ্লাই" : "AI auto-reply"}
          onCheckedChange={(nextAi) => setConfirmAiNext(nextAi)}
        />
      </label>

      <Dialog open={confirmAiNext !== null} onOpenChange={(open) => !open && !pending && setConfirmAiNext(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {confirmAiNext
                ? bn
                  ? "অটো-রিপ্লাই চালু করবেন?"
                  : "Turn on auto-reply?"
                : bn
                  ? "অটো-রিপ্লাই বন্ধ করবেন?"
                  : "Turn off auto-reply?"}
            </DialogTitle>
            <DialogDescription>
              {confirmAiNext
                ? bn
                  ? "চালু করলে AI আবার এই চ্যাটে কাস্টমারের প্রশ্নের অটোমেটিক উত্তর দেওয়া শুরু করবে।"
                  : "The AI will resume answering customer messages automatically in this chat."
                : bn
                  ? "বন্ধ করলে এই চ্যাটে AI আর অটোমেটিক রিপ্লাই দেবে না—আপনাকে নিজে রিপ্লাই দিতে হবে।"
                  : "The AI will stop auto-replying in this chat until you turn it back on."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmAiNext(null)} disabled={pending}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant={confirmAiNext ? "success" : "destructive"}
              disabled={pending}
              onClick={confirmChange}
            >
              {pending && <Loader2 className="animate-spin" />}
              {confirmAiNext ? (bn ? "অটো-রিপ্লাই চালু করুন" : "Turn on auto-reply") : bn ? "অটো-রিপ্লাই বন্ধ করুন" : "Turn off auto-reply"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
