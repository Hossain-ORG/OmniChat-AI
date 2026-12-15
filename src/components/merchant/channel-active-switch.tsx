"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { withTopLoader } from "@/components/shared/top-loader";
import type { Lang } from "@/lib/i18n";
import { toggleChannelAction } from "@/server/actions/channels";

export function ChannelActiveSwitch({
  id,
  name,
  isActive,
  lang = "en",
  readOnly = false,
}: {
  id: string;
  name: string;
  isActive: boolean;
  lang?: Lang;
  readOnly?: boolean;
}) {
  const bn = lang === "bn";
  const [checked, setChecked] = useState(isActive);
  const [confirmNext, setConfirmNext] = useState<boolean | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  useEffect(() => {
    if (!pending) setChecked(isActive);
  }, [isActive, pending]);

  function confirmToggle() {
    if (confirmNext === null) return;
    const next = confirmNext;
    setChecked(next);
    startTransition(async () => {
      const res = await withTopLoader(() => toggleChannelAction({ id }));
      if (res.ok) toast.success(res.message);
      else {
        setChecked(!next);
        toast.error(res.message);
      }
      setConfirmNext(null);
      router.refresh();
    });
  }

  return (
    <>
      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
        <Switch
          checked={checked}
          disabled={pending || readOnly}
          aria-label={`Toggle ${name}`}
          onCheckedChange={(next) => setConfirmNext(next)}
        />
        <span>{checked ? (bn ? "চালু" : "Active") : bn ? "বন্ধ" : "Paused"}</span>
      </label>

      <Dialog open={confirmNext !== null} onOpenChange={(open) => !open && !pending && setConfirmNext(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {confirmNext
                ? bn
                  ? `${name} চ্যানেল চালু করবেন?`
                  : `Enable ${name}?`
                : bn
                  ? `${name} চ্যানেল বন্ধ করবেন?`
                  : `Pause ${name}?`}
            </DialogTitle>
            <DialogDescription>
              {confirmNext
                ? bn
                  ? "চালু করলে এই পেজ/অ্যাকাউন্টে AI আবার অটোমেটিক রিপ্লাই দেওয়া শুরু করবে।"
                  : "The AI will resume replying to messages on this channel."
                : bn
                  ? "বন্ধ করলে এই পেজ/অ্যাকাউন্টে AI অটোমেটিক রিপ্লাই দেওয়া থামিয়ে দেবে।"
                  : "The AI will stop auto-replying on this channel until you turn it back on."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmNext(null)} disabled={pending}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant={confirmNext ? "success" : "destructive"}
              disabled={pending}
              onClick={confirmToggle}
            >
              {pending && <Loader2 className="animate-spin" />}
              {confirmNext ? (bn ? "হ্যাঁ, চালু করুন" : "Yes, enable") : bn ? "হ্যাঁ, বন্ধ করুন" : "Yes, pause"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
