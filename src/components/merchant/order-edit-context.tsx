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
export function OrderEditProvider({ value, children }: { value: OrderEditContextValue; children: ReactNode }) {
  return <OrderEditContext.Provider value={value}>{children}</OrderEditContext.Provider>;
}

export function useOrderEditContext() {
  return useContext(OrderEditContext);
}
