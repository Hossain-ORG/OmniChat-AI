"use client";

import { currentLang, toast } from "@/lib/toast";
import type { FieldErrors, FieldValues, Path, UseFormReturn } from "react-hook-form";
import type { ActionResult } from "@/lib/action-result";
import { doneTopLoader } from "@/components/shared/top-loader";

/**
 * Smoothly scroll to and focus the first invalid field in the active form.
 */
export function scrollToFirstError(fieldNames?: string[]): void {
  if (typeof document === "undefined") return;
  requestAnimationFrame(() => {
    let target: HTMLElement | null = null;
    if (fieldNames?.length) {
      for (const name of fieldNames) {
        const el = document.querySelector<HTMLElement>(
          `[name="${CSS.escape(name)}"], [data-field="${CSS.escape(name)}"]`,
        );
        if (el) {
          target = el;
          break;
        }
      }
    }
    if (!target) {
      target = document.querySelector<HTMLElement>('[aria-invalid="true"]');
    }
    if (!target) return;
    const details = target.closest("details");
    if (details && !details.open) details.open = true;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    if (typeof target.focus === "function") {
      try {
        target.focus({ preventScroll: true });
      } catch {
        // Ignore non-focusable elements
      }
    }
  });
}

/** True when the page is in Bangla (the `lang` cookie, or the app default when it has not been set). */
export function isBanglaClient(): boolean {
  return currentLang() === "bn";
}

/**
 * Use as the second argument to `form.handleSubmit(onValid, onInvalid)` so client-side
 * validation errors show a toast and scroll smoothly into view.
 */
export function handleInvalidForm<TFieldValues extends FieldValues>(errors: FieldErrors<TFieldValues>): void {
  const keys = Object.keys(errors);
  const first = keys[0] ? errors[keys[0] as keyof TFieldValues] : undefined;
  const bn = isBanglaClient();
  const msg =
    first && typeof first === "object" && "message" in first && typeof first.message === "string"
      ? first.message
      : bn
        ? "অনুগ্রহ করে লাল চিহ্নিত ঘরগুলো ঠিক করুন।"
        : "Please fix the highlighted fields.";
  toast.error(msg);
  scrollToFirstError(keys);
}

/**
 * Apply a server action result to a react-hook-form instance: server-side field errors are shown
 * beneath the matching inputs, the page scrolls to the first error, and a toast reports overall status.
 */
export function handleActionResult<TFieldValues extends FieldValues, TContext, TTransformed>(
  result: ActionResult<unknown>,
  form?: UseFormReturn<TFieldValues, TContext, TTransformed>,
  successFallback?: string,
): boolean {
  doneTopLoader();
  const bn = isBanglaClient();
  if (result.ok) {
    toast.success(result.message ?? successFallback ?? (bn ? "সংরক্ষণ করা হয়েছে" : "Saved"));
    return true;
  }
  const errorKeys: string[] = [];
  if (form && result.fieldErrors) {
    for (const [field, messages] of Object.entries(result.fieldErrors)) {
      if (messages?.length) {
        errorKeys.push(field);
        form.setError(field as Path<TFieldValues>, { type: "server", message: messages[0] });
      }
    }
  }
  if (errorKeys.length > 0) scrollToFirstError(errorKeys);
  toast.error(result.message);
  return false;
}
