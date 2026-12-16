"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import type { OrderStatus } from "@prisma/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { updateOrderStatusAction } from "@/server/actions/orders";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";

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
        <SelectTrigger className={cn("h-8 w-[130px] text-xs font-semibold", TONE[value])} aria-label={bn ? "অর্ডার স্ট্যাটাস" : "Order status"}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(LABEL) as OrderStatus[]).map((s) => (
            <SelectItem key={s} value={s}>
              {LABEL[s][lang]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <ConfirmDialog
        open={Boolean(confirmNext)}
        onOpenChange={(open) => !open && setConfirmNext(null)}
        title={bn ? "অর্ডার স্ট্যাটাস পরিবর্তন করবেন?" : "Change order status?"}
        description={
          confirmNext &&
          (bn
            ? `অর্ডারের অবস্থা "${LABEL[value].bn}" থেকে "${LABEL[confirmNext].bn}" করা হবে।${confirmNext === "CANCELLED" ? " অর্ডার বাতিল করলে পণ্যের স্টক অটোমেটিক ফিরে আসবে।" : value === "CANCELLED" ? " পুনরায় চালু করলে পণ্যের স্টক আবার কমবে।" : ""}`
            : `Order status will change from "${LABEL[value].en}" to "${LABEL[confirmNext].en}".${confirmNext === "CANCELLED" ? " Cancelling will restore product stock automatically." : value === "CANCELLED" ? " Re-opening will deduct product stock again." : ""}`)
        }
        confirmLabel={bn ? "হ্যাঁ, পরিবর্তন করুন" : "Yes, change"}
        destructive={confirmNext === "CANCELLED"}
        pending={pending}
        onConfirm={handleConfirm}
      />
    </>
  );
}
