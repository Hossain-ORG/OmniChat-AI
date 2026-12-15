"use client";

import { NumberInput } from "@/components/shared/number-input";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { deliveryDiscountOn } from "@/lib/delivery";
import { cn, formatMoney } from "@/lib/utils";
import type { SettingsInput } from "@/lib/validations/settings";
import { format } from "date-fns";
import { bn as bnLocale } from "date-fns/locale";
import { CalendarIcon, Gift, X } from "lucide-react";
import { useState } from "react";
import { useWatch, type UseFormReturn } from "react-hook-form";

/** "2026-12-31" ↔ a local Date at midnight (what the calendar works with). */
function toDate(value: string): Date | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
}

export function DeliveryOfferFields({
  form,
  bn,
}: {
  form: UseFormReturn<SettingsInput>;
  bn: boolean;
}) {
  const [open, setOpen] = useState(false);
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
  const today = new Date();
  today.setHours(0, 0, 0, 0);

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
                      ? `অফারে ঢাকার ভেতরে ${formatMoney(preview(inside))}, বাইরে ${formatMoney(preview(outside))}।`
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
          render={({ field }) => {
            const selected = toDate(field.value);
            return (
              <FormItem>
                <FormLabel>
                  {bn ? "অফারের শেষ তারিখ" : "Offer ends on"}
                </FormLabel>
                <div className="relative">
                  <Popover open={open} onOpenChange={setOpen}>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          type="button"
                          variant="outline"
                          className={cn(
                            "h-10 w-full justify-start border-input bg-white/[0.03] px-3 text-left font-normal",
                            !selected && "text-muted-foreground",
                            selected && "pr-10",
                          )}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4 opacity-70" />
                          {selected
                            ? format(
                                selected,
                                "d MMMM yyyy",
                                bn ? { locale: bnLocale } : undefined,
                              )
                            : bn
                              ? "তারিখ বেছে নিন"
                              : "Pick a date"}
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        captionLayout="dropdown"
                        startMonth={today}
                        endMonth={new Date(today.getFullYear() + 5, 11)}
                        selected={selected}
                        defaultMonth={selected}
                        disabled={{ before: today }}
                        locale={bn ? bnLocale : undefined}
                        onSelect={(d) => {
                          field.onChange(d ? format(d, "yyyy-MM-dd") : "");
                          setOpen(false);
                        }}
                        autoFocus
                      />
                    </PopoverContent>
                  </Popover>
                  {selected && (
                    <Button
                      type="button"
                      variant="ghost"
                      className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2 rounded-md p-0 text-muted-foreground hover:bg-white/[0.08] hover:text-white"
                      aria-label={bn ? "তারিখ মুছুন" : "Clear date"}
                      onClick={() => field.onChange("")}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                <FormDescription>
                  {bn
                    ? "এই দিনের শেষ পর্যন্ত ছাড় চলবে। খালি রাখলে কোনো শেষ তারিখ নেই।"
                    : "The discount runs to the end of this day. Leave empty for no end date."}
                </FormDescription>
                <FormMessage />
              </FormItem>
            );
          }}
        />
      </div>
    </div>
  );
}
