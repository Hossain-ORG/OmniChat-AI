"use client";

import { forwardRef } from "react";
import { Input } from "@/components/ui/input";

type NumberInputProps = Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> & {
  value: number;
  onChange: (value: number) => void;
};

const BN_DIGIT_MAP: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
};

/**
 * Numeric input for react-hook-form fields typed as `number` with automatic comma grouping.
 * An empty box becomes NaN, which the Zod schema reports as "… must be a number" beneath the field.
 */
export const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(({ value, onChange, ...rest }, ref) => {
  const formatted = Number.isFinite(value) ? Math.trunc(value).toLocaleString("en-US") : "";

  return (
    <Input
      ref={ref}
      type="text"
      inputMode="numeric"
      value={formatted}
      onChange={(e) => {
        const normalized = e.target.value.replace(/[০-৯]/g, (d) => BN_DIGIT_MAP[d] ?? d);
        const digits = normalized.replace(/[^\d]/g, "");
        onChange(digits === "" ? Number.NaN : Number(digits));
      }}
      {...rest}
    />
  );
});
NumberInput.displayName = "NumberInput";
