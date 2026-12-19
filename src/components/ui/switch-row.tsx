"use client";

import * as React from "react";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/**
 * A settings toggle shown as a tappable card: title and help text on the left, the switch on the right.
 * The whole card toggles, the border lights up when it is on, and long help text wraps under the
 * title instead of squeezing the switch. Use it for every on/off setting so they all look the same.
 */
export function SwitchRow({
  title,
  description,
  checked,
  onCheckedChange,
  disabled,
  icon,
  className,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Optional lucide icon shown in a small tile before the title. */
  icon?: React.ReactNode;
  className?: string;
  /** Extra fields that belong to this setting, shown inside the card while it is on. */
  children?: React.ReactNode;
}) {
  const id = React.useId();
  return (
    <div
      className={cn(
        "rounded-xl border transition-colors",
        checked
          ? "border-primary/40 bg-primary/[0.07]"
          : "border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.04]",
        disabled && "opacity-60",
        className,
      )}
    >
      <label
        htmlFor={id}
        className={cn(
          "flex items-start gap-3.5 p-4",
          disabled ? "cursor-not-allowed" : "cursor-pointer",
        )}
      >
        {icon && (
          <span
            className={cn(
              "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors [&_svg]:h-[18px] [&_svg]:w-[18px]",
              checked
                ? "bg-primary/20 text-primary"
                : "bg-white/[0.06] text-slate-400",
            )}
          >
            {icon}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold leading-snug text-white">
            {title}
          </span>
          {description && (
            <span className="mt-1 block text-[0.8rem] leading-relaxed text-slate-400">
              {description}
            </span>
          )}
        </span>
        <Switch
          id={id}
          checked={checked}
          onCheckedChange={onCheckedChange}
          disabled={disabled}
          className="mt-0.5"
        />
      </label>
      {checked && children && (
        <div className="border-t border-white/[0.06] p-4 pt-3.5">
          {children}
        </div>
      )}
    </div>
  );
}

/** Stacks related switch rows with even spacing. */
export function SwitchGroup({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn("space-y-2.5", className)}>{children}</div>;
}
