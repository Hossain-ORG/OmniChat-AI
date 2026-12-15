"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "@/lib/toast";
import type { OrderStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { updateOrderStatusAction } from "@/server/actions/orders";

const TONE: Record<OrderStatus, string> = {
  PENDING: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  CONFIRMED: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  CANCELLED: "border-red-500/30 bg-red-500/10 text-red-300",
};

const LABEL: Record<OrderStatus, { en: string; bn: string }> = {
  PENDING: { en: "Pending", bn: "পেন্ডিং" },
  CONFIRMED: { en: "Confirmed", bn: "কনফার্মড" },
  CANCELLED: { en: "Cancelled", bn: "বাতিল" },
};

export function OrderStatusSelect({ orderId, status, lang = "en" }: { orderId: string; status: OrderStatus; lang?: Lang }) {
  const bn = lang === "bn";
  const [value, setValue] = useState<OrderStatus>(status);
  const [confirmNext, setConfirmNext] = useState<OrderStatus | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  useEffect(() => {
    if (!pending) setValue(status);
  }, [status, pending]);

  function handleConfirm() {
    if (!confirmNext) return;
    const nextStatus = confirmNext;
    const previous = value;
    setValue(nextStatus);
    setConfirmNext(null);
    startTransition(async () => {
      const result = await updateOrderStatusAction({ orderId, status: nextStatus });
      if (result.ok) toast.success(result.message);
      else {
        setValue(previous);
        toast.error(result.message);
      }
      router.refresh();
    });
  }

  return (
    <>
      <Select
        value={value}
        disabled={pending}
        onValueChange={(next) => {
          const nextStatus = next as OrderStatus;
          if (nextStatus === value) return;
          setConfirmNext(nextStatus);
        }}
      >
        <SelectTrigger className={cn("h-8 w-[130px] text-xs font-semibold", TONE[value])} aria-label="Order status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="PENDING">Pending</SelectItem>
          <SelectItem value="CONFIRMED">Confirmed</SelectItem>
          <SelectItem value="CANCELLED">Cancelled</SelectItem>
        </SelectContent>
      </Select>

      <Dialog open={Boolean(confirmNext)} onOpenChange={(open) => !open && !pending && setConfirmNext(null)}>
        <DialogContent className="flex max-w-md flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
            <DialogTitle>{bn ? "অর্ডার স্ট্যাটাস পরিবর্তন করবেন?" : "Change order status?"}</DialogTitle>
            <DialogDescription>
              {confirmNext && (
                bn
                  ? `অর্ডারের অবস্থা "${LABEL[value].bn}" থেকে "${LABEL[confirmNext].bn}" করা হবে।${confirmNext === "CANCELLED" ? " অর্ডার বাতিল করলে পণ্যের স্টক অটোমেটিক ফিরে আসবে।" : value === "CANCELLED" ? " পুনরায় চালু করলে পণ্যের স্টক আবার কমবে।" : ""}`
                  : `Order status will change from "${LABEL[value].en}" to "${LABEL[confirmNext].en}".${confirmNext === "CANCELLED" ? " Cancelling will restore product stock automatically." : value === "CANCELLED" ? " Re-opening will deduct product stock again." : ""}`
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="shrink-0 border-t border-white/[0.08] bg-card px-6 py-4">
            <Button type="button" variant="outline" onClick={() => setConfirmNext(null)} disabled={pending}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant={confirmNext === "CANCELLED" ? "destructive" : "default"}
              onClick={handleConfirm}
              disabled={pending}
            >
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {bn ? "নিশ্চিত করুন" : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
