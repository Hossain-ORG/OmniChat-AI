"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button, type ButtonProps } from "@/components/ui/button";
import { isBanglaClient } from "@/lib/form-feedback";

export function CopyButton({ value, label = "Copy", variant = "outline", size = "sm" }: { value: string; label?: string; variant?: ButtonProps["variant"]; size?: ButtonProps["size"] }) {
  const [copied, setCopied] = useState(false);
  const bn = isBanglaClient();
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          toast.success(bn ? "ক্লিপবোর্ডে কপি হয়েছে" : "Copied to clipboard");
          setTimeout(() => setCopied(false), 1500);
        } catch {
          toast.error(bn ? "ক্লিপবোর্ড পাওয়া যায়নি" : "Clipboard is not available");
        }
      }}
    >
      {copied ? <Check /> : <Copy />}
      {copied ? (bn ? "কপি হয়েছে" : "Copied") : label}
    </Button>
  );
}
