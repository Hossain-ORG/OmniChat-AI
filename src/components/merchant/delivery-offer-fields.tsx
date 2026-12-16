"use client";

import { NumberInput } from "@/components/shared/number-input";
import { DatePicker } from "@/components/shared/date-picker";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { deliveryDiscountOn } from "@/lib/delivery";
import { cn, formatMoney } from "@/lib/utils";
import { localDigits } from "@/lib/i18n";
import type { SettingsInput } from "@/lib/validations/settings";
import { Gift } from "lucide-react";
import { useWatch, type UseFormReturn } from "react-hook-form";

export function DeliveryOfferFields({
  form,
  bn,
}: {
  form: UseFormReturn<SettingsInput>;
  bn: boolean;
}) {
  const [type, discount, inside, outside] = useWatch({
    control: form.control,
    name: [
      "deliveryDiscountType",
      "deliveryDiscount",
      "deliveryChargeInsideDhaka",
      "deliveryChargeOutsideDhaka",
    ],
  });

  const value = Number(discount) || 0;
  const preview = (base: number) => {
    const charge = Number(base) || 0;
    return (
      charge -
      deliveryDiscountOn(
        { deliveryDiscountType: type, deliveryDiscount: value },
        charge,
      )
    );
  };
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  return (
    <div className="space-y-4 rounded-xl border border-white/10 bg-white/[0.02] p-4">
      <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
        <Gift className="h-4 w-4 text-primary" />
        {bn ? "ডেলিভারি অফার" : "Delivery offer"}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          control={form.control}
          name="deliveryOfferTitle"
          render={({ field }) => (
            <FormItem className="sm:col-span-2">
              <FormLabel>{bn ? "অফারের নাম" : "Offer title"}</FormLabel>
              <FormControl>
                <Input
                  placeholder={
                    bn
                      ? "যেমন: স্পেশাল ডেলিভারি অফার"
                      : "e.g. Special Delivery Offer"
                  }
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="deliveryDiscount"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{bn ? "ছাড়ের পরিমাণ" : "Discount"}</FormLabel>
              <div className="flex gap-2">
                <FormControl>
                  <NumberInput
                    placeholder={type === "PERCENT" ? "e.g. 50" : "e.g. 70"}
                    {...field}
                    onChange={(n) =>
                      field.onChange(type === "PERCENT" && n > 100 ? 100 : n)
                    }
                  />
                </FormControl>
                <FormField
                  control={form.control}
                  name="deliveryDiscountType"
                  render={({ field: typeField }) => (
                    <div
                      className="flex shrink-0 rounded-lg border border-white/10 bg-white/[0.03] p-1"
                      role="radiogroup"
                    >
                      {(
                        [
                          { v: "AMOUNT", label: bn ? "৳ টাকা" : "৳ Amount" },
                          { v: "PERCENT", label: bn ? "% শতাংশ" : "% Percent" },
                        ] as const
                      ).map((o) => (
                        <button
                          key={o.v}
                          type="button"
                          role="radio"
                          aria-checked={typeField.value === o.v}
                          onClick={() => {
                            typeField.onChange(o.v);
                            if (o.v === "PERCENT" && value > 100) {
                              form.setValue("deliveryDiscount", 100, {
                                shouldDirty: true,
                              });
                            }
                            void form.trigger("deliveryDiscount");
                          }}
                          className={cn(
                            "rounded-md px-3 text-xs font-medium transition",
                            typeField.value === o.v
                              ? "bg-primary text-primary-foreground shadow-soft"
                              : "text-slate-300 hover:bg-white/[0.08] hover:text-white",
                          )}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                  )}
                />
              </div>
              <FormDescription>
                <span className="block">
                  {value > 0
                    ? bn
                      ? `অফারে ঢাকার ভেতরে ${localDigits(formatMoney(preview(inside)), "bn")}, বাইরে ${localDigits(formatMoney(preview(outside)), "bn")}।`
                      : `With the offer: inside Dhaka ${formatMoney(preview(inside))}, outside ${formatMoney(preview(outside))}.`
                    : bn
                      ? "অফার না থাকলে ০ রাখুন।"
                      : "Keep 0 for no offer."}
                </span>
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="deliveryDiscountEndsAt"
          render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {bn ? "অফারের শেষ তারিখ" : "Offer ends on"}
                </FormLabel>
                <FormControl>
                  <DatePicker
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    lang={bn ? "bn" : "en"}
                    min={todayIso}
                    clearable
                  />
                </FormControl>
                <FormDescription>
                  {bn
                    ? "এই দিনের শেষ পর্যন্ত ছাড় চলবে। খালি রাখলে কোনো শেষ তারিখ নেই।"
                    : "The discount runs to the end of this day. Leave empty for no end date."}
                </FormDescription>
                <FormMessage />
              </FormItem>
          )}
        />
      </div>
    </div>
  );
}
