"use client";

import { toast } from "sonner";
import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import type { ActionResult } from "@/lib/action-result";

/**
 * Apply a server action result to a react-hook-form instance: server-side field errors are shown
 * beneath the matching inputs, and a toast reports overall success/failure.
 */
export function handleActionResult<TFieldValues extends FieldValues, TContext, TTransformed>(
  result: ActionResult<unknown>,
  form?: UseFormReturn<TFieldValues, TContext, TTransformed>,
  successFallback = "Saved",
): boolean {
  if (result.ok) {
    toast.success(result.message ?? successFallback);
    return true;
  }
  if (form && result.fieldErrors) {
    for (const [field, messages] of Object.entries(result.fieldErrors)) {
      if (messages?.length) form.setError(field as Path<TFieldValues>, { type: "server", message: messages[0] });
    }
  }
  toast.error(result.message);
  return false;
}
