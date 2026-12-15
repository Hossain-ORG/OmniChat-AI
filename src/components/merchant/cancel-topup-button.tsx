"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, Eye, Loader2, XCircle } from "lucide-react";
import { toast } from "@/lib/toast";
import type { TopupRequestStatus } from "@prisma/client";
import type { Lang } from "@/lib/i18n";
import { localDigits } from "@/lib/i18n";
import { formatMoney, formatNumber } from "@/lib/utils";
import { cancelTopupRequestAction } from "@/server/actions/billing";
import { Badge } from "@/components/ui/badge";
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

export function MerchantTopupActions({
  requestId,
  status,
  packageName,
  transactionId,
  senderNumber,
  amountBdt,
  credits,
  createdAt,
  adminNote,
  lang = "en",
  readOnly = false,
}: {
  requestId: string;
  status: TopupRequestStatus;
  packageName: string;
  transactionId: string;
  senderNumber?: string | null;
  amountBdt: number;
  credits: number;
  createdAt: string;
  adminNote?: string | null;
  lang?: Lang;
  /** View-only billing access: no cancel button. */
  readOnly?: boolean;
}) {
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);
  const [viewOpen, setViewOpen] = useState(false);

  return (
    <>
      <div className="flex items-center justify-end gap-1">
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
        {status === "PENDING" && !readOnly && (
          <CancelTopupButton requestId={requestId} transactionId={transactionId} lang={lang} />
        )}
      </div>

      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{bn ? "টপ-আপ রিকোয়েস্টের বিস্তারিত" : "Top-up request details"}</DialogTitle>
            <DialogDescription>
              {bn ? "আপনার পাঠানো বিকাশ পেমেন্টের তথ্য ও বর্তমান অবস্থা।" : "Details and status of your submitted bKash top-up request."}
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
                  <Clock /> {bn ? "যাচাই চলছে" : "Pending"}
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

            {adminNote && (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-xs">
                <p className="text-[11px] text-muted-foreground">
                  {status === "REJECTED"
                    ? bn
                      ? "বাতিলের কারণ"
                      : "Rejection reason"
                    : bn
                      ? "অ্যাডমিন নোট"
                      : "Admin note"}
                </p>
                <p className="mt-1 text-slate-200">{adminNote}</p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setViewOpen(false)}>
              {bn ? "বন্ধ করুন" : "Close"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
