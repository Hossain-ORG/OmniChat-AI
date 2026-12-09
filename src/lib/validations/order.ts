import { z } from "zod";
import { idSchema } from "./common";

export const ORDER_STATUSES = ["PENDING", "CONFIRMED", "CANCELLED"] as const;
export const orderStatusSchema = z.enum(ORDER_STATUSES);
export const updateOrderStatusSchema = z.object({ orderId: idSchema, status: orderStatusSchema });
