"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, XCircle } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Lang } from "@/lib/i18n";
import { cancelCreditOrderAction, checkCreditOrderAction } from "@/server/actions/billing";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";

/** "Check again" on an unfinished RFC Pay payment: asks the gateway and adds the credits if it was paid. */
export function CheckCreditOrderButton({ orderId, lang = "en" }: { orderId: string; lang?: Lang }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function check() {
    setBusy(true);
    try {
      const res = await checkCreditOrderAction(orderId);
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button type="button" size="sm" variant="ghost" className="h-7 gap-1.5 px-2 text-xs" onClick={check} disabled={busy}>
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
      {bn ? "আবার চেক করুন" : "Check again"}
    </Button>
  );
}

/** Cancels an open checkout so it can't be paid by surprise later. */
export function CancelCreditOrderButton({ orderId, summary, lang = "en" }: { orderId: string; summary: string; lang?: Lang }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function cancel() {
    setBusy(true);
    try {
      const res = await cancelCreditOrderAction(orderId);
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
      setOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-7 gap-1.5 px-2 text-xs text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
        onClick={() => setOpen(true)}
      >
        <XCircle className="h-3.5 w-3.5" />
        {bn ? "বাতিল করুন" : "Cancel"}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        destructive
        pending={busy}
        title={bn ? "পেমেন্টটি বাতিল করবেন?" : "Cancel this payment?"}
        description={
          bn
            ? `${summary}। টাকা পাঠিয়ে থাকলে বাতিল করবেন না, "আবার চেক করুন" চাপুন।`
            : `${summary}. If you already sent the money, don't cancel; press "Check again" instead.`
        }
        confirmLabel={bn ? "বাতিল করুন" : "Cancel payment"}
        cancelLabel={bn ? "না, রাখুন" : "Keep it"}
        onConfirm={cancel}
      />
    </>
  );
}
