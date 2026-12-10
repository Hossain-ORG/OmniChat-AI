"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface TextareaProps extends React.ComponentProps<"textarea"> {
  maxCount?: number;
  showCount?: boolean;
}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, onChange, onInput, value, defaultValue, maxLength, maxCount, showCount, ...props }, ref) => {
    const innerRef = React.useRef<HTMLTextAreaElement | null>(null);
    const [uncontrolledCount, setUncontrolledCount] = React.useState(() =>
      typeof defaultValue === "string" ? defaultValue.length : 0,
    );

    const setRefs = React.useCallback(
      (node: HTMLTextAreaElement | null) => {
        innerRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    const resize = React.useCallback(() => {
      const el = innerRef.current;
      if (!el || el.clientWidth === 0) return;
      el.style.height = "auto";
      const maxHeight = parseFloat(getComputedStyle(el).maxHeight);
      if (Number.isFinite(maxHeight) && maxHeight > 0 && el.scrollHeight > maxHeight) {
        el.style.height = `${maxHeight}px`;
        el.style.overflowY = "auto";
      } else {
        el.style.height = `${el.scrollHeight}px`;
        el.style.overflowY = "hidden";
      }
    }, []);

    React.useEffect(() => {
      resize();
    }, [resize, value, defaultValue]);

    React.useEffect(() => {
      const el = innerRef.current;
      if (!el) return;
      const observer = new ResizeObserver(() => resize());
      observer.observe(el);
      window.addEventListener("resize", resize);
      return () => {
        observer.disconnect();
        window.removeEventListener("resize", resize);
      };
    }, [resize]);

    const limit = maxCount ?? maxLength;
    const shouldShowCount = showCount ?? Boolean(limit);
    const count = typeof value === "string" ? value.length : uncontrolledCount;
    const isOver = Boolean(limit && count > limit);
    const isNear = Boolean(limit && !isOver && count >= limit * 0.9);

    const textareaEl = (
      <textarea
        className={cn(
          "flex min-h-[80px] w-full resize-none rounded-lg border border-input bg-white/[0.03] px-3 py-2 text-sm shadow-soft transition-colors placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/10",
          className,
        )}
        ref={setRefs}
        value={value}
        defaultValue={defaultValue}
        maxLength={maxLength}
        onInput={(e) => {
          setUncontrolledCount(e.currentTarget.value.length);
          resize();
          onInput?.(e);
        }}
        onChange={(e) => {
          setUncontrolledCount(e.currentTarget.value.length);
          resize();
          onChange?.(e);
        }}
        {...props}
      />
    );

    if (!shouldShowCount) return textareaEl;

    return (
      <div className="w-full">
        {textareaEl}
        <div
          className={cn(
            "mt-1 flex justify-end text-[11px] tabular-nums",
            isOver ? "font-medium text-rose-400" : isNear ? "text-amber-300" : "text-muted-foreground",
          )}
        >
          {limit ? `${count} / ${limit}` : count}
        </div>
      </div>
    );
  },
);
Textarea.displayName = "Textarea";

export { Textarea };
