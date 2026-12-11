"use client";

import { Textarea } from "@/components/ui/textarea";

export interface MarkdownTextareaProps {
  value?: string;
  onChange?: (nextValue: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  rows?: number;
  className?: string;
  name?: string;
  id?: string;
  "aria-invalid"?: boolean | "true" | "false";
}

export function MarkdownTextarea({ onChange, ...props }: MarkdownTextareaProps) {
  return (
    <Textarea
      showCount={false}
      onChange={(e) => onChange?.(e.target.value)}
      {...props}
    />
  );
}
