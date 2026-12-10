"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { localDigits } from "@/lib/i18n";
import { formatMoney, formatNumber } from "@/lib/utils";
import { reviewTopupRequestAction } from "@/server/actions/billing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export function TopupReviewActions({
  requestId,
  workspaceName,
  transactionId,
  amountBdt,
  credits,
  lang = "en",
}: {
  requestId: string;
  workspaceName: string;
  transactionId: string;
  amountBdt: number;
  credits: number;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);
  const router = useRouter();

  const [decision, setDecision] = useState<"APPROVED" | "REJECTED" | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function validateNote(nextNote: string, currentDecision: "APPROVED" | "REJECTED" | null) {
    if (currentDecision === "REJECTED" && nextNote.trim().length < 3) {
      return bn ? "বাতিলের কারণ উল্লেখ করা আবশ্যক (কমপক্ষে ৩ অক্ষর)" : "Rejection reason is required (min 3 characters)";
    }
    return null;
  }

  async function confirmReview() {
    if (!decision) return;
    const err = validateNote(adminNote, decision);
    if (err) {
      setNoteError(err);
      return;
    }
    setSubmitting(true);
    try {
      const res = await reviewTopupRequestAction({
        requestId,
        decision,
        adminNote,
      });
      if (res.ok) {
        toast.success(res.message);
        setDecision(null);
        setAdminNote("");
        setNoteError(null);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="flex items-center justify-end gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="success"
          onClick={() => {
            setAdminNote("");
            setNoteError(null);
            setDecision("APPROVED");
          }}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {bn ? "অ্যাপ্রুভ" : "Approve"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="border-rose-500/30 text-rose-300 hover:bg-rose-500/10"
          onClick={() => {
            setAdminNote("");
            setNoteError(null);
            setDecision("REJECTED");
          }}
        >
          <XCircle className="h-3.5 w-3.5" />
          {bn ? "বাতিল" : "Reject"}
        </Button>
      </div>

      <Dialog open={Boolean(decision)} onOpenChange={(open) => !open && setDecision(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {decision === "APPROVED"
                ? bn
                  ? "পেমেন্ট অ্যাপ্রুভ করবেন?"
                  : "Approve payment?"
                : bn
                  ? "পেমেন্ট রিকোয়েস্ট বাতিল করবেন?"
                  : "Reject top-up request?"}
            </DialogTitle>
            <DialogDescription>
              {decision === "APPROVED"
                ? bn
                  ? `${workspaceName} · TrxID ${transactionId} যাচাই করে ${money(amountBdt)}-এর বিপরীতে ${n(credits)} ক্রেডিট যোগ করা হবে।`
                  : `${workspaceName} · Verify TrxID ${transactionId} (${money(amountBdt)}) and add ${n(credits)} paid credits.`
                : bn
                  ? `${workspaceName} · TrxID ${transactionId} রিকোয়েস্টটি বাতিল হিসেবে চিহ্নিত হবে।`
                  : `${workspaceName} · TrxID ${transactionId} will be marked as rejected.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor={`note-${requestId}`}>
              {decision === "REJECTED"
                ? bn
                  ? "বাতিলের কারণ"
                  : "Rejection reason"
                : bn
                  ? "নোট (ঐচ্ছিক)"
                  : "Note (optional)"}
            </Label>
            <Textarea
              id={`note-${requestId}`}
              rows={2}
              value={adminNote}
              onChange={(e) => {
                const val = e.target.value;
                setAdminNote(val);
                setNoteError(validateNote(val, decision));
              }}
              placeholder={
                decision === "APPROVED"
                  ? bn
                    ? "যেমন: বিকাশ স্টেটমেন্টে পাওয়া গেছে"
                    : "e.g. Verified in bKash statement"
                  : bn
                    ? "যেমন: ট্রানজেকশন আইডি মেলেনি"
                    : "e.g. Transaction ID not found"
              }
            />
            {noteError && <p className="text-xs font-medium text-rose-400">{noteError}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDecision(null)} disabled={submitting}>
              {bn ? "ফিরে যান" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant={decision === "APPROVED" ? "success" : "destructive"}
              onClick={confirmReview}
              disabled={submitting}
            >
              {submitting && <Loader2 className="animate-spin" />}
              {decision === "APPROVED" ? (bn ? "নিশ্চিত ও অ্যাপ্রুভ করুন" : "Confirm & approve") : bn ? "বাতিল নিশ্চিত করুন" : "Confirm reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
