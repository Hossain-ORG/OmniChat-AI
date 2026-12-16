"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import type { ActionResult } from "@/lib/action-result";

/**
 * Runs a server action, shows its message as a toast (in the page language) and refreshes the page.
 * `busy` holds the tag of the action that is running, so one button can show a spinner.
 */
export function useRunAction() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const run = async <T = undefined>(tag: string, fn: () => Promise<ActionResult<T>>) => {
    setBusy(tag);
    try {
      const res = await fn();
      if (res.ok) toast.success(res.message ?? "Done");
      else toast.error(res.message);
      startTransition(() => router.refresh());
      return res;
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}
