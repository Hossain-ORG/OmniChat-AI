"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import type { Lang } from "@/lib/i18n";
import { cancelTopupRequestAction } from "@/server/actions/billing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function CancelTopupButton({
  requestId,
  transactionId,
  lang = "en",
}: {
  requestId: string;
  transactionId: string;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function confirmCancel() {
    setSubmitting(true);
    try {
      const res = await cancelTopupRequestAction(requestId);
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
        setOpen(false);
        router.refresh();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-7 px-2 text-xs text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
        onClick={() => setOpen(true)}
      >
        <XCircle className="h-3.5 w-3.5" />
        {bn ? "বাতিল করুন" : "Cancel"}
      </Button>

      <Dialog open={open} onOpenChange={(next) => !submitting && setOpen(next)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{bn ? "টপ-আপ রিকোয়েস্ট বাতিল করবেন?" : "Cancel top-up request?"}</DialogTitle>
            <DialogDescription>
              {bn
                ? `আপনি কি TrxID "${transactionId}"-এর পেন্ডিং রিকোয়েস্টটি বাতিল করতে চান?`
                : `Are you sure you want to cancel your pending request for TrxID "${transactionId}"?`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={submitting}>
              {bn ? "ফিরে যান" : "Keep"}
            </Button>
            <Button type="button" variant="destructive" onClick={confirmCancel} disabled={submitting}>
              {submitting && <Loader2 className="animate-spin" />}
              {bn ? "হ্যাঁ, বাতিল করুন" : "Yes, cancel"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
