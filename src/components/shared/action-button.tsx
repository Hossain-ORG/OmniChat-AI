"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { withTopLoader } from "@/components/shared/top-loader";
import type { ActionResult } from "@/lib/action-result";

interface ActionButtonProps<P> {
  /** A server action taking a single (validated) payload. */
  action: (payload: P) => Promise<ActionResult<unknown>>;
  payload: P;
  children: ReactNode;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
  /** When set, a confirmation dialog is shown first. */
  confirm?: { title: string; description: ReactNode; confirmLabel?: string; destructive?: boolean };
}

/** Runs a server action with a loading state, optional confirmation dialog and toast feedback. */
export function ActionButton<P>({ action, payload, children, variant = "outline", size = "sm", className, confirm }: ActionButtonProps<P>) {
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const router = useRouter();

  const run = () =>
    startTransition(async () => {
      const result = await withTopLoader(() => action(payload));
      if (result.ok) toast.success(result.message ?? "Done");
      else toast.error(result.message);
      setOpen(false);
      router.refresh();
    });

  const button = (
    <Button type="button" variant={variant} size={size} className={className} disabled={pending} onClick={() => (confirm ? setOpen(true) : run())}>
      {pending && !confirm ? <Loader2 className="animate-spin" /> : null}
      {children}
    </Button>
  );

  if (!confirm) return button;
  return (
    <>
      {button}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{confirm.title}</DialogTitle>
            <DialogDescription>{confirm.description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={pending}>
                Cancel
              </Button>
            </DialogClose>
            <Button variant={confirm.destructive ? "destructive" : "default"} onClick={run} disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {confirm.confirmLabel ?? "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
