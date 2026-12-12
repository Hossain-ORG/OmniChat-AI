"use client";

import * as React from "react";
import { MARKDOWN_PROSE_CLASSES, markdownToHtml } from "@/lib/markdown";
import { cn } from "@/lib/utils";

export interface TextareaProps extends React.ComponentProps<"textarea"> {
  maxCount?: number;
  showCount?: boolean;
  markdown?: boolean;
}

function inlineNodeToMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent ?? "").replace(/\u00A0/g, " ").replace(/\u200B/g, "");
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const el = node as HTMLElement;
  const tag = el.tagName;
  if (tag === "BR") return "\n";

  const inner = Array.from(el.childNodes).map(inlineNodeToMarkdown).join("");
  if (tag === "STRONG" || tag === "B") return inner.trim() ? `**${inner}**` : inner;
  if (tag === "EM" || tag === "I") return inner.trim() ? `*${inner}*` : inner;
  if (tag === "CODE") return inner.trim() ? `\`${inner}\`` : inner;
  return inner;
}

function domToMarkdown(root: HTMLElement): string {
  const blocks: string[] = [];

  for (const child of Array.from(root.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const txt = (child.textContent ?? "").replace(/\u00A0/g, " ").replace(/\u200B/g, "");
      if (txt.trim()) blocks.push(txt);
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue;
    const el = child as HTMLElement;
    const tag = el.tagName;

    if (tag === "H1") {
      blocks.push(`# ${Array.from(el.childNodes).map(inlineNodeToMarkdown).join("").trim()}`);
    } else if (tag === "H2") {
      blocks.push(`## ${Array.from(el.childNodes).map(inlineNodeToMarkdown).join("").trim()}`);
    } else if (tag === "H3") {
      blocks.push(`### ${Array.from(el.childNodes).map(inlineNodeToMarkdown).join("").trim()}`);
    } else if (tag === "UL") {
      const items = Array.from(el.children)
        .filter((c) => c.tagName === "LI")
        .map((li) => `- ${Array.from(li.childNodes).map(inlineNodeToMarkdown).join("").trim()}`);
      if (items.length > 0) blocks.push(items.join("\n"));
    } else if (tag === "OL") {
      const items = Array.from(el.children)
        .filter((c) => c.tagName === "LI")
        .map((li, idx) => `${idx + 1}. ${Array.from(li.childNodes).map(inlineNodeToMarkdown).join("").trim()}`);
      if (items.length > 0) blocks.push(items.join("\n"));
    } else {
      const inner = Array.from(el.childNodes).map(inlineNodeToMarkdown).join("").replace(/\n+$/, "");
      blocks.push(inner);
    }
  }

  return blocks.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function syncBanglaOrderedLists(root: HTMLElement) {
  const ols = root.querySelectorAll("ol");
  ols.forEach((ol) => {
    const hasBangla = /[\u0980-\u09FF]/.test(ol.textContent ?? "");
    if (hasBangla) {
      ol.classList.add("bn-ol");
      ol.style.listStyleType = "bengali";
    } else {
      ol.classList.remove("bn-ol");
      ol.style.listStyleType = "";
    }
  });
}

function tryApplyLiveMarkdownShortcut(editor: HTMLElement): boolean {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return false;
  const range = sel.getRangeAt(0);
  if (!editor.contains(range.startContainer)) return false;

  let block: HTMLElement | null =
    range.startContainer.nodeType === Node.ELEMENT_NODE
      ? (range.startContainer as HTMLElement)
      : range.startContainer.parentElement;
  while (block && block.parentElement !== editor) {
    block = block.parentElement;
  }

  const text = (block ? block.textContent : editor.textContent) ?? "";
  const cleanText = text.replace(/\u00A0/g, " ");

  if (block && (block.tagName === "P" || block.tagName === "DIV")) {
    const headingMatch = cleanText.match(/^(#{1,3})\s(.*)$/);
    if (headingMatch && cleanText.startsWith(`${headingMatch[1]} `)) {
      const level = headingMatch[1].length;
      const rest = headingMatch[2];
      const h = document.createElement(`h${level}`);
      h.textContent = rest;
      if (!rest) h.appendChild(document.createElement("br"));
      block.replaceWith(h);
      const nextRange = document.createRange();
      nextRange.selectNodeContents(h);
      nextRange.collapse(false);
      sel.removeAllRanges();
      sel.addRange(nextRange);
      return true;
    }

    if (/^[-*]\s$/.test(cleanText)) {
      block.textContent = "";
      document.execCommand("insertUnorderedList");
      return true;
    }

    if (/^(?:1|১)[.)]\s$/.test(cleanText)) {
      const isBnDigit = cleanText.startsWith("১");
      block.textContent = "";
      document.execCommand("insertOrderedList");
      if (isBnDigit) {
        const curSel = window.getSelection();
        let node: Node | null = curSel?.anchorNode ?? null;
        while (node && node !== editor) {
          if (node.nodeType === Node.ELEMENT_NODE && (node as HTMLElement).tagName === "OL") {
            (node as HTMLElement).classList.add("bn-ol");
            (node as HTMLElement).style.listStyleType = "bengali";
            break;
          }
          node = node.parentNode;
        }
      }
      return true;
    }
  }

  if (range.startContainer.nodeType === Node.TEXT_NODE) {
    const tNode = range.startContainer as Text;
    const before = tNode.textContent?.slice(0, range.startOffset) ?? "";
    const boldMatch = before.match(/\*\*([^*\n]+)\*\*$/);
    if (boldMatch && boldMatch.index !== undefined) {
      const after = tNode.textContent?.slice(range.startOffset) ?? "";
      const prefix = before.slice(0, boldMatch.index);
      const strong = document.createElement("strong");
      strong.textContent = boldMatch[1];

      const parent = tNode.parentNode;
      if (parent) {
        if (prefix) parent.insertBefore(document.createTextNode(prefix), tNode);
        parent.insertBefore(strong, tNode);
        const afterNode = document.createTextNode(after || "\u200B");
        parent.insertBefore(afterNode, tNode);
        parent.removeChild(tNode);

        const nextRange = document.createRange();
        nextRange.setStart(afterNode, after ? 0 : 1);
        nextRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(nextRange);
        return true;
      }
    }
  }

  return false;
}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      className,
      onChange,
      onInput,
      onBlur,
      onFocus,
      onKeyDown,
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
      name,
      id,
      ...props
    },
    ref,
  ) => {
    const innerRef = React.useRef<HTMLTextAreaElement | null>(null);
    const editorRef = React.useRef<HTMLDivElement | null>(null);
    const lastEmittedRef = React.useRef<string | null>(null);
    const [uncontrolledValue, setUncontrolledValue] = React.useState(() =>
      typeof defaultValue === "string" ? defaultValue : "",
    );

    const setRefs = React.useCallback(
      (node: HTMLTextAreaElement | null) => {
        innerRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    const resizePlain = React.useCallback(() => {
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
      if (!markdown) resizePlain();
    }, [markdown, resizePlain, value, defaultValue]);

    React.useEffect(() => {
      if (markdown) return;
      const el = innerRef.current;
      if (!el) return;
      const observer = new ResizeObserver(() => resizePlain());
      observer.observe(el);
      window.addEventListener("resize", resizePlain);
      return () => {
        observer.disconnect();
        window.removeEventListener("resize", resizePlain);
      };
    }, [markdown, resizePlain]);

    const currentStrValue = typeof value === "string" ? value : uncontrolledValue;

    React.useEffect(() => {
      if (!markdown) return;
      const el = editorRef.current;
      if (!el) return;
      if (lastEmittedRef.current === currentStrValue && (el.innerHTML !== "" || !currentStrValue.trim())) return;
      lastEmittedRef.current = currentStrValue;
      el.innerHTML = markdownToHtml(currentStrValue);
      syncBanglaOrderedLists(el);
    }, [markdown, currentStrValue]);

    function emitMarkdownChange() {
      const el = editorRef.current;
      if (!el) return;
      syncBanglaOrderedLists(el);
      const md = domToMarkdown(el);
      lastEmittedRef.current = md;
      if (value === undefined) setUncontrolledValue(md);
      const syntheticEvent = {
        target: { value: md, name: name ?? "" },
        currentTarget: { value: md, name: name ?? "" },
      } as unknown as React.ChangeEvent<HTMLTextAreaElement>;
      onChange?.(syntheticEvent);
    }

    const limit = maxCount ?? maxLength;
    const shouldShowCount = showCount ?? Boolean(limit);
    const count = currentStrValue.length;
    const isOver = Boolean(limit && count > limit);
    const isNear = Boolean(limit && !isOver && count >= limit * 0.9);
    const minHeightPx = rows <= 1 ? 40 : Math.max(80, rows * 24 + 16);

    const controlEl = markdown ? (
      <div className="relative w-full">
        {!currentStrValue.trim() && placeholder && (
          <span className="pointer-events-none absolute left-3 top-2.5 select-none text-sm text-muted-foreground/70">
            {placeholder}
          </span>
        )}
        <div
          ref={editorRef}
          contentEditable={!disabled && !readOnly}
          role="textbox"
          aria-multiline="true"
          id={id}
          data-name={name}
          aria-invalid={props["aria-invalid"]}
          suppressContentEditableWarning
          style={{ minHeight: `${minHeightPx}px` }}
          onInput={() => {
            const el = editorRef.current;
            if (el) tryApplyLiveMarkdownShortcut(el);
            emitMarkdownChange();
          }}
          onPaste={(e) => {
            if (disabled || readOnly) return;
            const text = e.clipboardData.getData("text/plain");
            if (!text) return;
            e.preventDefault();
            const hasMarkdown =
              /(^|\n)\s*(#{1,3}\s|[-*]\s|(?:\d+|[০-৯]+)[.)]\s)|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`/.test(text);
            if (hasMarkdown) {
              const html = markdownToHtml(text);
              document.execCommand("insertHTML", false, html);
            } else {
              document.execCommand("insertText", false, text);
            }
            emitMarkdownChange();
          }}
          onKeyDown={onKeyDown as unknown as React.KeyboardEventHandler<HTMLDivElement>}
          onBlur={onBlur as unknown as React.FocusEventHandler<HTMLDivElement>}
          onFocus={onFocus as unknown as React.FocusEventHandler<HTMLDivElement>}
          className={cn(
            "w-full rounded-lg border border-input bg-white/[0.03] px-3 py-2 text-sm leading-relaxed text-slate-100 shadow-soft transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/10",
            disabled && "cursor-not-allowed opacity-50",
            ...MARKDOWN_PROSE_CLASSES,
            className,
          )}
        />
      </div>
    ) : (
      <textarea
        className={cn(
          "flex min-h-[80px] w-full resize-none rounded-lg border border-input bg-white/[0.03] px-3 py-2 text-sm shadow-soft transition-colors placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/10",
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
        name={name}
        id={id}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
        onFocus={onFocus}
        onInput={(e) => {
          if (value === undefined) setUncontrolledValue(e.currentTarget.value);
          resizePlain();
          onInput?.(e);
        }}
        onChange={(e) => {
          if (value === undefined) setUncontrolledValue(e.currentTarget.value);
          resizePlain();
          onChange?.(e);
        }}
        {...props}
      />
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
