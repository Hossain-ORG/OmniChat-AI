"use client";

import { MoonStar } from "lucide-react";
import type { UseFormReturn } from "react-hook-form";
import { FormField, FormItem, FormMessage } from "@/components/ui/form";
import { SwitchRow } from "@/components/ui/switch-row";
import { TimeRangeField } from "@/components/shared/time-range-field";

export interface QuietHoursValues {
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
}

/** Quiet hours switch with its time range, for any form that has the three quiet-hours fields. */
export function QuietHoursFields({
  form,
  bn,
  className,
}: {
  form: UseFormReturn<QuietHoursValues>;
  bn: boolean;
  className?: string;
}) {
  const start = form.watch("quietHoursStart");
  const end = form.watch("quietHoursEnd");
  return (
    <FormField
      control={form.control}
      name="quietHoursEnabled"
      render={({ field }) => (
        <SwitchRow
          className={className}
          icon={<MoonStar />}
          checked={field.value}
          onCheckedChange={field.onChange}
          title={bn ? "কোয়াইট আওয়ার" : "Quiet hours"}
          description={
            bn
              ? "এই সময়ে কোনো নোটিফিকেশনে সাউন্ড হবে না, ফোনেও নিঃশব্দে আসবে। বেল আর অ্যাপের ভেতরে সব আগের মতোই দেখাবে। শুধু আপনার জন্য।"
              : "No sounds during this time, and phone alerts arrive silently. Everything still shows in the bell and the app. Just for you."
          }
        >
          <TimeRangeField
            bn={bn}
            start={start}
            end={end}
            onStartChange={(v) => form.setValue("quietHoursStart", v, { shouldDirty: true, shouldValidate: true })}
            onEndChange={(v) => form.setValue("quietHoursEnd", v, { shouldDirty: true, shouldValidate: true })}
          />
          <FormField control={form.control} name="quietHoursEnd" render={() => <FormItem><FormMessage /></FormItem>} />
        </SwitchRow>
      )}
    />
  );
}
