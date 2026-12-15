"use client";

import * as React from "react";
import { MARKDOWN_PROSE_CLASSES, markdownToHtml } from "@/lib/markdown";
import { cn } from "@/lib/utils";

export interface TextareaProps extends React.ComponentProps<"textarea"> {
  maxCount?: number;
  showCount?: boolean;
  /**
   * Markdown text: while focused the box shows the raw markdown to edit; when it is not focused
   * (or read-only) it shows the formatted text. Click the formatted view to edit again.
   */
  markdown?: boolean;
}

function syncBanglaOrderedLists(root: HTMLElement) {
  root.querySelectorAll("ol").forEach((ol) => {
    const hasBangla = /[ঀ-৿]/.test(ol.textContent ?? "");
    ol.classList.toggle("bn-ol", hasBangla);
    ol.style.listStyleType = hasBangla ? "bengali" : "";
  });
}

const BOX_CLASSES =
  "w-full rounded-lg border border-input bg-white/[0.03] px-3 py-2 text-sm shadow-soft transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/10";

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      className,
      onChange,
      onInput,
      onBlur,
      onFocus,
      value,
      defaultValue,
      maxLength,
      maxCount,
      showCount,
      markdown = true,
      placeholder,
      rows = 3,
      disabled,
      readOnly,
      ...props
    },
    ref,
  ) => {
    const innerRef = React.useRef<HTMLTextAreaElement | null>(null);
    const previewRef = React.useRef<HTMLDivElement | null>(null);
    const [focused, setFocused] = React.useState(false);
    const [uncontrolledValue, setUncontrolledValue] = React.useState(() =>
      typeof defaultValue === "string" ? defaultValue : "",
    );
    const currentStrValue = typeof value === "string" ? value : uncontrolledValue;

    // Formatted view: markdown text that is not being edited right now. Empty boxes stay a plain
    // textarea so the placeholder shows and a click goes straight into typing.
    const showPreview = markdown && !focused && currentStrValue.trim() !== "";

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
      if (!showPreview) resize();
    }, [showPreview, resize, currentStrValue]);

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

    React.useEffect(() => {
      if (showPreview && previewRef.current) syncBanglaOrderedLists(previewRef.current);
    }, [showPreview, currentStrValue]);

    const previewHtml = React.useMemo(() => (showPreview ? markdownToHtml(currentStrValue) : ""), [showPreview, currentStrValue]);

    function startEditing() {
      if (disabled || readOnly) return;
      setFocused(true);
      // The textarea is hidden while the formatted view shows; focus it once it is visible.
      requestAnimationFrame(() => {
        const el = innerRef.current;
        if (!el) return;
        el.focus();
        const end = el.value.length;
        el.setSelectionRange(end, end);
      });
    }

    const limit = maxCount ?? maxLength;
    const shouldShowCount = showCount ?? Boolean(limit);
    const count = currentStrValue.length;
    const isOver = Boolean(limit && count > limit);
    const isNear = Boolean(limit && !isOver && count >= limit * 0.9);
    const minHeightPx = rows <= 1 ? 40 : Math.max(80, rows * 24 + 16);

    const controlEl = (
      <>
        {showPreview && (
          <div
            ref={previewRef}
            role="textbox"
            aria-readonly={readOnly || disabled ? true : undefined}
            aria-multiline="true"
            aria-invalid={props["aria-invalid"]}
            tabIndex={disabled ? -1 : 0}
            onClick={startEditing}
            onFocus={startEditing}
            style={{ minHeight: `${minHeightPx}px` }}
            className={cn(
              BOX_CLASSES,
              "leading-relaxed text-slate-100",
              disabled ? "cursor-not-allowed opacity-50" : !readOnly && "cursor-text",
              ...MARKDOWN_PROSE_CLASSES,
              className,
            )}
            dangerouslySetInnerHTML={{ __html: previewHtml }}
          />
        )}
        <textarea
          className={cn(
            BOX_CLASSES,
            "flex min-h-[80px] resize-none placeholder:text-muted-foreground/70 disabled:cursor-not-allowed disabled:opacity-50",
            showPreview && "hidden",
            className,
          )}
          ref={setRefs}
          value={value}
          defaultValue={defaultValue}
          maxLength={maxLength}
          placeholder={placeholder}
          rows={rows}
          disabled={disabled}
          readOnly={readOnly}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          onInput={(e) => {
            if (value === undefined) setUncontrolledValue(e.currentTarget.value);
            resize();
            onInput?.(e);
          }}
          onChange={(e) => {
            if (value === undefined) setUncontrolledValue(e.currentTarget.value);
            resize();
            onChange?.(e);
          }}
          {...props}
        />
      </>
    );

    if (!shouldShowCount) return controlEl;

    return (
      <div className="w-full">
        {controlEl}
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
