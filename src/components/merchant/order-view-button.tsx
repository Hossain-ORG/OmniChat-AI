"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Eye, MapPin, MessageSquare, Pencil, Phone } from "lucide-react";
import type { ChannelType, DeliveryArea, OrderSource, OrderStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ChannelBadge, OrderSourceBadge, OrderStatusBadge, TestOrderBadge } from "@/components/shared/status-badges";
import { OrderStatusSelect } from "@/components/merchant/order-status-select";
import { ManualOrderDialog, type ManualOrderEdit, type ManualOrderProductOption } from "@/components/merchant/manual-order-dialog";
import { useOrderEditContext } from "@/components/merchant/order-edit-context";
import { localDigits, type Lang } from "@/lib/i18n";
import { formatMoney } from "@/lib/utils";

export interface OrderViewData {
  id: string;
  orderNumber: number;
  orderCode: string;
  createdAtText: string;
  customerName: string;
  phone: string;
  address: string;
  deliveryArea: DeliveryArea;
  subtotal: number;
  deliveryCharge: number;
  total: number;
  status: OrderStatus;
  channelType: ChannelType;
  source: OrderSource;
  isTest: boolean;
  isSandbox?: boolean;
  conversationId: string | null;
  note: string | null;
  items: Array<{
    id: string;
    productId: string | null;
    productTitle: string;
    variant: string | null;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
}

export function OrderViewButton({
  order,
  currency,
  lang = "en",
}: {
  order: OrderViewData;
  currency: string;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const editCtx = useOrderEditContext();

  // An order can be edited unless it is cancelled, or one of its products was deleted.
  const canEdit =
    Boolean(editCtx) &&
    !order.isSandbox &&
    order.status !== "CANCELLED" &&
    order.items.length > 0 &&
    order.items.every((i) => i.productId && editCtx!.products.some((p) => p.id === i.productId));

  const editSetup = useMemo((): { edit: ManualOrderEdit; products: ManualOrderProductOption[] } | null => {
    if (!canEdit || !editCtx) return null;
    const inOrderQty = new Map<string, number>();
    const inOrderPrice = new Map<string, number>();
    for (const i of order.items) {
      if (!i.productId) continue;
      inOrderQty.set(i.productId, (inOrderQty.get(i.productId) ?? 0) + i.quantity);
      if (!inOrderPrice.has(i.productId)) inOrderPrice.set(i.productId, i.unitPrice);
    }
    // Stock already held by this order is available again while editing; existing lines keep their old price.
    const products = editCtx.products.map((p) => ({
      ...p,
      stock: p.stock + (inOrderQty.get(p.id) ?? 0),
      price: inOrderPrice.get(p.id) ?? p.price,
    }));
    return {
      products,
      edit: {
        orderId: order.id,
        orderCode: order.orderCode,
        previousTotal: order.total,
        values: {
          customerName: order.customerName,
          phone: order.phone,
          address: order.address,
          deliveryArea: order.deliveryArea,
          deliveryCharge: order.deliveryCharge,
          channelType: order.channelType,
          status: order.status === "CONFIRMED" ? "CONFIRMED" : "PENDING",
          isTest: order.isTest,
          note: order.note ?? "",
          items: order.items.map((i) => ({ productId: i.productId!, quantity: i.quantity, variant: i.variant ?? "" })),
        },
      },
    };
  }, [canEdit, editCtx, order]);

  return (
    <>
      <div className="inline-flex items-center justify-end gap-1">
      {editSetup && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-amber-300 hover:bg-amber-500/15 hover:text-amber-200"
          onClick={() => setEditOpen(true)}
          title={bn ? "এডিট করুন" : "Edit"}
          aria-label={bn ? `অর্ডার ${order.orderCode} এডিট করুন` : `Edit order ${order.orderCode}`}
        >
          <Pencil className="h-4 w-4" />
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8 text-sky-300 hover:bg-sky-500/15 hover:text-sky-200"
        onClick={() => setOpen(true)}
        title={bn ? "বিস্তারিত দেখুন" : "View details"}
        aria-label={bn ? `অর্ডার ${order.orderCode} দেখুন` : `View order ${order.orderCode}`}
      >
        <Eye className="h-4 w-4" />
      </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[90vh] max-w-xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
            <div className="flex flex-wrap items-center gap-2.5">
              <DialogTitle>
                {bn ? `অর্ডার ${order.orderCode}` : `Order ${order.orderCode}`}
              </DialogTitle>
              <OrderStatusBadge status={order.status} />
              {order.isSandbox ? (
                <TestOrderBadge lang={lang} sandbox />
              ) : (
                <>
                  <ChannelBadge type={order.channelType} />
                  {order.isTest && <TestOrderBadge lang={lang} />}
                </>
              )}
              <OrderSourceBadge source={order.source} lang={lang} />
            </div>
            <DialogDescription>{order.createdAtText}</DialogDescription>
          </DialogHeader>

          <div className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-6 py-5 text-sm">
            <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {bn ? "কাস্টমার ও ডেলিভারি তথ্য" : "Customer & delivery"}
              </p>
              <p className="font-semibold text-white">{order.customerName}</p>
              <a href={`tel:${order.phone}`} className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline">
                <Phone className="h-3.5 w-3.5" /> {order.phone}
              </a>
              <p className="flex items-start gap-1.5 text-xs text-slate-300">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span>{order.address}</span>
              </p>
              <div>
                <Badge variant="muted">
                  {order.deliveryArea === "INSIDE_DHAKA"
                    ? bn
                      ? "ঢাকার ভেতরে"
                      : "Inside Dhaka"
                    : bn
                      ? "ঢাকার বাইরে"
                      : "Outside Dhaka"}
                </Badge>
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {bn ? "পণ্যসমূহ" : "Items"}
              </p>
              <ul className="divide-y divide-white/[0.06]">
                {order.items.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="font-medium text-white">
                        {item.productTitle}
                        {item.variant ? <span className="text-muted-foreground"> ({item.variant})</span> : null}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {localDigits(formatMoney(item.unitPrice, currency), lang)} × {localDigits(item.quantity, lang)}
                      </p>
                    </div>
                    <span className="shrink-0 font-medium tabular-nums text-slate-200">
                      {localDigits(formatMoney(item.lineTotal, currency), lang)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="space-y-1 border-t border-white/[0.08] pt-3 text-xs">
                <div className="flex justify-between text-muted-foreground">
                  <span>{bn ? "সাবটোটাল" : "Subtotal"}</span>
                  <span className="tabular-nums">{localDigits(formatMoney(order.subtotal, currency), lang)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>{bn ? "ডেলিভারি চার্জ" : "Delivery charge"}</span>
                  <span className="tabular-nums">{localDigits(formatMoney(order.deliveryCharge, currency), lang)}</span>
                </div>
                <div className="flex justify-between pt-1 text-sm font-semibold text-white">
                  <span>{bn ? "সর্বমোট" : "Total"}</span>
                  <span className="tabular-nums">{localDigits(formatMoney(order.total, currency), lang)}</span>
                </div>
              </div>
            </div>

            {order.note && (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 text-xs text-slate-300">
                <span className="font-medium text-muted-foreground">{bn ? "নোট: " : "Note: "}</span>
                {order.note}
              </div>
            )}
          </div>

          <DialogFooter className="shrink-0 flex-row flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-background/95 px-6 py-4 sm:justify-between">
            <OrderStatusSelect orderId={order.id} status={order.status} lang={lang} />
            <div className="flex flex-wrap items-center justify-end gap-2">
              {editSetup && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setOpen(false);
                    setEditOpen(true);
                  }}
                >
                  <Pencil className="h-4 w-4" />
                  {bn ? "এডিট" : "Edit"}
                </Button>
              )}
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {bn ? "বন্ধ করুন" : "Close"}
              </Button>
              {order.conversationId && (
                <Button asChild>
                  <Link href={`/dashboard/inbox?c=${order.conversationId}`}>
                    <MessageSquare className="h-4 w-4" />
                    {bn ? "চ্যাট দেখুন" : "View chat"}
                  </Link>
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {editSetup && editCtx && (
        <ManualOrderDialog
          products={editSetup.products}
          currency={currency}
          defaultInsideDhaka={editCtx.defaultInsideDhaka}
          defaultOutsideDhaka={editCtx.defaultOutsideDhaka}
          lang={lang}
          edit={editSetup.edit}
          open={editOpen}
          onOpenChange={setEditOpen}
        />
      )}
    </>
  );
}
