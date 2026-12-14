import type { DeliveryArea, Workspace } from "@prisma/client";

type DeliveryWorkspace = Pick<
  Workspace,
  | "deliveryChargeInsideDhaka"
  | "deliveryChargeOutsideDhaka"
  | "deliveryDiscount"
  | "deliveryDiscountType"
  | "deliveryDiscountEndsAt"
>;

/** True while the workspace's delivery offer is running. */
export function isDeliveryOfferActive(ws: DeliveryWorkspace, now: Date = new Date()): boolean {
  if (ws.deliveryDiscount <= 0) return false;
  return !ws.deliveryDiscountEndsAt || now.getTime() <= ws.deliveryDiscountEndsAt.getTime();
}

/** Regular delivery charge for an area, before any offer. */
export function baseDeliveryCharge(ws: DeliveryWorkspace, area: DeliveryArea): number {
  return area === "INSIDE_DHAKA" ? ws.deliveryChargeInsideDhaka : ws.deliveryChargeOutsideDhaka;
}

/** Taka taken off a delivery charge of `base` by the offer (whole taka, never more than base). */
export function deliveryDiscountOn(ws: Pick<DeliveryWorkspace, "deliveryDiscount" | "deliveryDiscountType">, base: number): number {
  const off = ws.deliveryDiscountType === "PERCENT" ? Math.round((base * Math.min(ws.deliveryDiscount, 100)) / 100) : ws.deliveryDiscount;
  return Math.min(base, Math.max(0, off));
}

/** Delivery charge the customer actually pays right now (offer applied, never below 0). */
export function effectiveDeliveryCharge(ws: DeliveryWorkspace, area: DeliveryArea, now: Date = new Date()): number {
  const base = baseDeliveryCharge(ws, area);
  return isDeliveryOfferActive(ws, now) ? base - deliveryDiscountOn(ws, base) : base;
}

/** Bangladesh calendar date (y, m, d) → the last millisecond of that day in Bangladesh (UTC+6). */
export function endOfBdDay(year: number, monthIndex: number, day: number): Date {
  return new Date(Date.UTC(year, monthIndex, day, 23, 59, 59, 999) - 6 * 60 * 60 * 1000);
}

/** "2026-12-31" → end of that day in Bangladesh; anything else → null. */
export function offerEndFromDateInput(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const d = endOfBdDay(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Stored end moment → "2026-12-31" (its Bangladesh date). */
export function offerEndToDateInput(d: Date | null | undefined): string {
  if (!d) return "";
  return new Date(d.getTime() + 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
