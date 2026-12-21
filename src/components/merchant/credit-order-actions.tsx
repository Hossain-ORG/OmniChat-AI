"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, XCircle } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Lang } from "@/lib/i18n";
import { cancelCreditOrderAction, checkCreditOrderAction } from "@/server/actions/billing";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** "Check again" on an unfinished RFC Pay payment: asks the gateway and adds the credits if it was paid. */
export function CheckCreditOrderButton({
  orderId,
  lang = "en",
  iconOnly,
}: {
  orderId: string;
  lang?: Lang;
  /** Just the icon (with a tooltip), for rows where checking is rarely needed. */
  iconOnly?: boolean;
}) {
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

  const label = bn ? "আবার চেক করুন" : "Check again";
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className={iconOnly ? "h-8 w-8 p-0 text-slate-300" : "h-8 gap-1.5 px-2.5 text-xs"}
      onClick={check}
      disabled={busy}
      title={iconOnly ? label : undefined}
      aria-label={iconOnly ? label : undefined}
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
      {!iconOnly && label}
    </Button>
  );
}

/** Cancels an open checkout so it can't be paid by surprise later. */
export function CancelCreditOrderButton({
  orderId,
  summary,
  lang = "en",
  iconOnly,
}: {
  orderId: string;
  summary: string;
  lang?: Lang;
  /** Just the icon (with a tooltip), for table rows. */
  iconOnly?: boolean;
}) {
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
        variant="outline"
        className={cn(
          "h-8 border-rose-500/25 text-xs text-rose-400 hover:bg-rose-500/10 hover:text-rose-300",
          iconOnly ? "w-8 p-0" : "gap-1.5 px-2.5",
        )}
        onClick={() => setOpen(true)}
        title={iconOnly ? (bn ? "বাতিল করুন" : "Cancel") : undefined}
        aria-label={iconOnly ? (bn ? "বাতিল করুন" : "Cancel") : undefined}
      >
        <XCircle className="h-3.5 w-3.5" />
        {!iconOnly && (bn ? "বাতিল করুন" : "Cancel")}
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
