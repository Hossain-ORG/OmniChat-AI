"use client";

import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { currentLang } from "@/lib/toast";

/**
 * The app's own confirmation modal: every "are you sure?" question uses this one component.
 * Never use the browser's `window.confirm`, and don't hand-build another Dialog for a yes/no question.
 * Controlled: open it by setting `open`, and `onConfirm` runs when the person agrees.
 * Button texts default to the page language ("Cancel"/"Confirm" or "বাতিল"/"নিশ্চিত করুন").
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel,
  destructive = false,
  variant,
  pending = false,
  confirmDisabled = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** Extra content between the description and the buttons (e.g. a small summary box). */
  children?: ReactNode;
  confirmLabel?: ReactNode;
  cancelLabel?: ReactNode;
  destructive?: boolean;
  /** Confirm button style; overrides `destructive` (e.g. "success" for turning something on). */
  variant?: ButtonProps["variant"];
  /** Shows a spinner on the confirm button and blocks closing while the action runs. */
  pending?: boolean;
  /** Keeps the confirm button off until the form inside (children) is ready. */
  confirmDisabled?: boolean;
  onConfirm: () => void;
}) {
  const bn = currentLang() === "bn";
  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
            {cancelLabel ?? (bn ? "বাতিল" : "Cancel")}
          </Button>
          <Button type="button" variant={variant ?? (destructive ? "destructive" : "default")} disabled={pending || confirmDisabled} onClick={onConfirm}>
            {pending && <Loader2 className="animate-spin" />}
            {confirmLabel ?? (bn ? "নিশ্চিত করুন" : "Confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
