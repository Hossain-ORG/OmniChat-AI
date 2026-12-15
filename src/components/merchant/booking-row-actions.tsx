"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Calendar, Clock, Eye, Loader2, MapPin, Phone, UserRound } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Booking, BookingStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { withTopLoader } from "@/components/shared/top-loader";
import { localDigits, type Lang } from "@/lib/i18n";
import { formatBookingCode, formatDateTime, formatMoney } from "@/lib/utils";
import { updateBookingStatusAction } from "@/server/actions/bookings";

export function BookingStatusBadge({ status, lang = "en" }: { status: BookingStatus; lang?: Lang }) {
  const bn = lang === "bn";
  switch (status) {
    case "PENDING":
      return <Badge variant="warning">{bn ? "পেন্ডিং" : "Pending"}</Badge>;
    case "CONFIRMED":
      return <Badge variant="info">{bn ? "কনফার্মড" : "Confirmed"}</Badge>;
    case "COMPLETED":
      return <Badge variant="success">{bn ? "সম্পন্ন" : "Completed"}</Badge>;
    case "CANCELLED":
      return <Badge variant="destructive">{bn ? "বাতিল" : "Cancelled"}</Badge>;
  }
}

export function BookingRowActions({
  booking,
  currency = "BDT",
  lang = "en",
}: {
  booking: Booking;
  currency?: string;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [viewOpen, setViewOpen] = useState(false);
  const [confirmNext, setConfirmNext] = useState<BookingStatus | null>(null);
  const [pending, startTransition] = useTransition();

  const statusLabel = (s: BookingStatus) => {
    switch (s) {
      case "PENDING":
        return bn ? "পেন্ডিং" : "Pending";
      case "CONFIRMED":
        return bn ? "কনফার্মড" : "Confirmed";
      case "COMPLETED":
        return bn ? "সম্পন্ন" : "Completed";
      case "CANCELLED":
        return bn ? "বাতিল" : "Cancelled";
    }
  };

  function handleConfirmStatusChange() {
    if (!confirmNext || confirmNext === booking.status) {
      setConfirmNext(null);
      return;
    }
    const next = confirmNext;
    startTransition(async () => {
      const res = await withTopLoader(() => updateBookingStatusAction({ id: booking.id, status: next }));
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
      setConfirmNext(null);
      router.refresh();
    });
  }

  return (
    <>
      <div className="flex items-center justify-end gap-2">
        <Select
          value={booking.status}
          disabled={pending}
          onValueChange={(v) => {
            const next = v as BookingStatus;
            if (next !== booking.status) setConfirmNext(next);
          }}
        >
          <SelectTrigger className="h-8 w-[124px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="PENDING">{bn ? "পেন্ডিং" : "Pending"}</SelectItem>
            <SelectItem value="CONFIRMED">{bn ? "কনফার্মড" : "Confirmed"}</SelectItem>
            <SelectItem value="COMPLETED">{bn ? "সম্পন্ন" : "Completed"}</SelectItem>
            <SelectItem value="CANCELLED">{bn ? "বাতিল" : "Cancelled"}</SelectItem>
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-sky-300 hover:bg-sky-500/15 hover:text-sky-200"
          onClick={() => setViewOpen(true)}
          title={bn ? "বিস্তারিত দেখুন" : "View details"}
        >
          <Eye className="h-4 w-4" />
        </Button>
      </div>

      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {bn ? `বুকিং ${formatBookingCode(booking.bookingNumber, booking.createdAt)}` : `Booking ${formatBookingCode(booking.bookingNumber, booking.createdAt)}`}
            </DialogTitle>
            <DialogDescription>{formatDateTime(booking.createdAt)}</DialogDescription>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <BookingStatusBadge status={booking.status} lang={lang} />
              <Badge variant="outline">{booking.source === "AI" ? "AI" : bn ? "ম্যানুয়াল" : "Manual"}</Badge>
            </div>
          </DialogHeader>

          <div className="space-y-3 py-1 text-sm">
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
              <p className="text-[11px] text-muted-foreground">{bn ? "সার্ভিস ও ফি" : "Service & Fee"}</p>
              <p className="mt-0.5 font-semibold text-white">
                {booking.serviceTitle}
                {booking.packageName ? ` — ${booking.packageName}` : ""}
              </p>
              <p className="mt-1 font-semibold text-emerald-400 tabular-nums">
                {localDigits(formatMoney(booking.price, currency), lang)}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <UserRound className="h-3 w-3" /> {bn ? "কাস্টমার" : "Customer"}
                </p>
                <p className="mt-0.5 font-medium text-white">{booking.customerName}</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Phone className="h-3 w-3" /> {bn ? "ফোন" : "Phone"}
                </p>
                <p className="mt-0.5 font-mono text-xs text-slate-200">{booking.phone}</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Calendar className="h-3 w-3" /> {bn ? "তারিখ" : "Preferred date"}
                </p>
                <p className="mt-0.5 text-slate-200">{booking.preferredDate || "—"}</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Clock className="h-3 w-3" /> {bn ? "সময়" : "Preferred time"}
                </p>
                <p className="mt-0.5 text-slate-200">{booking.preferredTime || "—"}</p>
              </div>
            </div>

            {booking.location && (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <MapPin className="h-3 w-3" /> {bn ? "লোকেশন / ঠিকানা" : "Location"}
                </p>
                <p className="mt-0.5 text-slate-200">{booking.location}</p>
              </div>
            )}

            {booking.note && (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="text-[11px] text-muted-foreground">{bn ? "নোট" : "Note"}</p>
                <p className="mt-0.5 whitespace-pre-line text-slate-200">{booking.note}</p>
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

      <Dialog open={confirmNext !== null} onOpenChange={(o) => !o && !pending && setConfirmNext(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{bn ? "বুকিং স্ট্যাটাস পরিবর্তন করবেন?" : "Change booking status?"}</DialogTitle>
            <DialogDescription>
              {confirmNext
                ? bn
                  ? `বুকিং ${formatBookingCode(booking.bookingNumber, booking.createdAt)} (${booking.customerName})-এর স্ট্যাটাস "${statusLabel(booking.status)}" থেকে "${statusLabel(confirmNext)}" করতে চান?`
                  : `Change booking ${formatBookingCode(booking.bookingNumber, booking.createdAt)} (${booking.customerName}) status from "${statusLabel(booking.status)}" to "${statusLabel(confirmNext)}"?`
                : null}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmNext(null)} disabled={pending}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant={confirmNext === "CANCELLED" ? "destructive" : "default"}
              onClick={handleConfirmStatusChange}
              disabled={pending}
            >
              {pending && <Loader2 className="animate-spin" />}
              {bn ? "হ্যাঁ, পরিবর্তন করুন" : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
