"use client";

import { forwardRef } from "react";
import { Input } from "@/components/ui/input";

type NumberInputProps = Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> & {
  value: number;
  onChange: (value: number) => void;
};

/**
 * Numeric input for react-hook-form fields typed as `number`. An empty box becomes NaN,
 * which the Zod schema reports as "… must be a number" beneath the field.
 */
export const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(({ value, onChange, ...rest }, ref) => (
  <Input
    ref={ref}
    type="number"
    inputMode="numeric"
    min={0}
    step={1}
    value={Number.isFinite(value) ? value : ""}
    onChange={(e) => onChange(e.target.value === "" ? Number.NaN : e.target.valueAsNumber)}
    {...rest}
  />
));
NumberInput.displayName = "NumberInput";
