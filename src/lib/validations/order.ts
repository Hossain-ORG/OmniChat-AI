import { z } from "zod";
import { localDigits, type Lang } from "@/lib/i18n";
import { normalizeBdPhone } from "@/lib/utils";
import { idSchema } from "./common";

export const ORDER_STATUSES = ["PENDING", "CONFIRMED", "CANCELLED"] as const;
export const orderStatusSchema = z.enum(ORDER_STATUSES);
export const updateOrderStatusSchema = z.object({ orderId: idSchema, status: orderStatusSchema });

export function getCreateManualOrderSchema(lang: Lang = "en", stockByProductId?: Map<string, number>) {
  const bn = lang === "bn";
  const itemSchema = z.object({
    productId: idSchema,
    quantity: z.coerce
      .number({ invalid_type_error: bn ? "সঠিক পরিমাণ দিন" : "Quantity must be a number" })
      .int()
      .min(1, bn ? "পরিমাণ কমপক্ষে ১ হতে হবে" : "Quantity must be at least 1")
      .max(100, bn ? "পরিমাণ সর্বোচ্চ ১০০ হতে পারে" : "Quantity cannot exceed 100"),
    variant: z.string().trim().max(120),
  });

  return z.object({
    customerName: z
      .string()
      .trim()
      .min(2, bn ? "কাস্টমারের নাম কমপক্ষে ২ অক্ষরের হতে হবে" : "Customer name must be at least 2 characters")
      .max(120, bn ? "কাস্টমারের নাম অনেক বড়" : "Customer name is too long"),
    phone: z
      .string()
      .trim()
      .min(1, bn ? "ফোন নম্বর আবশ্যক" : "Phone number is required")
      .max(30)
      .refine(
        (v) => Boolean(normalizeBdPhone(v)),
        bn ? "সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX বা +88017XXXXXXXX)" : "Enter a valid Bangladeshi mobile number (e.g. 017XXXXXXXX or +88017XXXXXXXX)",
      ),
    address: z
      .string()
      .trim()
      .min(5, bn ? "ডেলিভারি ঠিকানা কমপক্ষে ৫ অক্ষরের হতে হবে" : "Delivery address must be at least 5 characters")
      .max(500, bn ? "ডেলিভারি ঠিকানা অনেক বড়" : "Delivery address is too long"),
    deliveryArea: z.enum(["INSIDE_DHAKA", "OUTSIDE_DHAKA"]),
    deliveryCharge: z.coerce
      .number({ invalid_type_error: bn ? "সঠিক ডেলিভারি চার্জ দিন" : "Delivery charge must be a number" })
      .int()
      .min(0, bn ? "ডেলিভারি চার্জ ০-এর কম হতে পারবে না" : "Delivery charge cannot be negative")
      .max(10000),
    channelType: z.enum(["MESSENGER", "INSTAGRAM", "WEB", "OTHERS"]),
    status: z.enum(["PENDING", "CONFIRMED"]),
    isTest: z.boolean(),
    note: z.string().trim().max(500),
    items: z.array(itemSchema).min(1, bn ? "কমপক্ষে একটি পণ্য নির্বাচন করুন" : "Select at least one product").max(20),
  }).superRefine((data, ctx) => {
    if (!stockByProductId) return;
    const totals = new Map<string, number>();
    data.items.forEach((item, idx) => {
      const stock = stockByProductId.get(item.productId);
      if (stock === undefined) return;
      const nextTotal = (totals.get(item.productId) ?? 0) + (Number.isFinite(item.quantity) ? item.quantity : 0);
      totals.set(item.productId, nextTotal);
      if (item.quantity > stock) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["items", idx, "quantity"],
          message: bn
            ? `স্টকে মাত্র ${localDigits(stock, "bn")}টি আছে`
            : `Only ${stock} available in stock`,
        });
      } else if (nextTotal > stock) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["items", idx, "quantity"],
          message: bn
            ? `এই পণ্যের মোট পরিমাণ স্টকের (${localDigits(stock, "bn")}টি) চেয়ে বেশি হতে পারবে না`
            : `Total quantity exceeds available stock (${stock})`,
        });
      }
    });
  });
}

export const createManualOrderSchema = getCreateManualOrderSchema("en");
export type CreateManualOrderInput = z.infer<typeof createManualOrderSchema>;
