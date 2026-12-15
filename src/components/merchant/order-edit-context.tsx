"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { ManualOrderProductOption } from "@/components/merchant/manual-order-dialog";

export interface OrderEditContextValue {
  products: ManualOrderProductOption[];
  defaultInsideDhaka: number;
  defaultOutsideDhaka: number;
}

const OrderEditContext = createContext<OrderEditContextValue | null>(null);

/** Shares the product list once for the whole orders table, so each row's edit dialog does not carry its own copy. */
/** `value: null` = read-only (view-only orders access): the view dialog shows no edit button. */
export function OrderEditProvider({ value, children }: { value: OrderEditContextValue | null; children: ReactNode }) {
  return <OrderEditContext.Provider value={value}>{children}</OrderEditContext.Provider>;
}

export function useOrderEditContext() {
  return useContext(OrderEditContext);
}
