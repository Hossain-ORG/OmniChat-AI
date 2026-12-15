"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, Eye, Loader2, XCircle } from "lucide-react";
import type { TopupRequestStatus } from "@prisma/client";
import type { Lang } from "@/lib/i18n";
import { localDigits } from "@/lib/i18n";
import { formatMoney, formatNumber } from "@/lib/utils";
import { reviewTopupRequestAction } from "@/server/actions/billing";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "@/lib/toast";

export function TopupReviewActions({
  requestId,
  status,
  workspaceName,
  userName,
  userEmail,
  packageName,
  transactionId,
  senderNumber,
  amountBdt,
  credits,
  createdAt,
  reviewedAt,
  reviewedByName,
  adminNote: existingAdminNote,
  lang = "en",
}: {
  requestId: string;
  status: TopupRequestStatus;
  workspaceName: string;
  userName: string;
  userEmail: string;
  packageName: string;
  transactionId: string;
  senderNumber?: string | null;
  amountBdt: number;
  credits: number;
  createdAt: string;
  reviewedAt?: string | null;
  reviewedByName?: string | null;
  adminNote?: string | null;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);
  const router = useRouter();

  const [viewOpen, setViewOpen] = useState(false);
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
          size="icon"
          variant="ghost"
          className="h-8 w-8 text-sky-300 hover:bg-sky-500/15 hover:text-sky-200"
          onClick={() => setViewOpen(true)}
          title={bn ? "বিস্তারিত দেখুন" : "View details"}
          aria-label={bn ? "বিস্তারিত দেখুন" : "View details"}
        >
          <Eye className="h-4 w-4" />
        </Button>
        {status === "PENDING" && (
          <>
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
          </>
        )}
      </div>

      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{bn ? "টপ-আপ রিকোয়েস্টের বিস্তারিত" : "Top-up request details"}</DialogTitle>
            <DialogDescription>
              {workspaceName} · {userName} ({userEmail})
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="text-[11px] text-muted-foreground">{bn ? "প্যাকেজ" : "Package"}</p>
                <p className="mt-0.5 font-semibold text-white">{packageName}</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="text-[11px] text-muted-foreground">{bn ? "টাকা ও ক্রেডিট" : "Amount & Credits"}</p>
                <p className="mt-0.5 font-semibold text-white">
                  {money(amountBdt)} <span className="text-xs text-emerald-400">(+{n(credits)})</span>
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="text-[11px] text-muted-foreground">TrxID</p>
                <p className="mt-0.5 font-mono text-xs font-semibold text-pink-300">{transactionId}</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="text-[11px] text-muted-foreground">{bn ? "ফোন নম্বর" : "Phone number"}</p>
                <p className="mt-0.5 font-mono text-xs text-slate-200">{senderNumber || "—"}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3.5 py-2.5">
              <div>
                <p className="text-[11px] text-muted-foreground">{bn ? "আবেদনের সময়" : "Submitted at"}</p>
                <p className="text-xs text-slate-200">
                  {new Date(createdAt).toLocaleString(bn ? "bn-BD" : "en-US", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </p>
              </div>
              {status === "PENDING" ? (
                <Badge variant="warning">
                  <Clock /> {bn ? "পেন্ডিং" : "Pending"}
                </Badge>
              ) : status === "APPROVED" ? (
                <Badge variant="success">
                  <CheckCircle2 /> {bn ? "অ্যাপ্রুভড" : "Approved"}
                </Badge>
              ) : (
                <Badge variant="destructive">
                  <XCircle /> {bn ? "বাতিল" : "Rejected"}
                </Badge>
              )}
            </div>

            {(reviewedByName || existingAdminNote) && (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-xs">
                {reviewedByName && (
                  <p className="text-muted-foreground">
                    {bn ? "যাচাই করেছেন:" : "Reviewed by:"}{" "}
                    <span className="font-medium text-white">{reviewedByName}</span>
                    {reviewedAt
                      ? ` · ${new Date(reviewedAt).toLocaleString(bn ? "bn-BD" : "en-US", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}`
                      : ""}
                  </p>
                )}
                {existingAdminNote && (
                  <p className="mt-1 text-slate-200">
                    {bn ? "নোট / কারণ:" : "Note / Reason:"} {existingAdminNote}
                  </p>
                )}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setViewOpen(false)}>
              {bn ? "বন্ধ করুন" : "Close"}
            </Button>
            {status === "PENDING" && (
              <>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => {
                    setViewOpen(false);
                    setAdminNote("");
                    setNoteError(null);
                    setDecision("REJECTED");
                  }}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  {bn ? "বাতিল" : "Reject"}
                </Button>
                <Button
                  type="button"
                  variant="success"
                  onClick={() => {
                    setViewOpen(false);
                    setAdminNote("");
                    setNoteError(null);
                    setDecision("APPROVED");
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {bn ? "অ্যাপ্রুভ" : "Approve"}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
