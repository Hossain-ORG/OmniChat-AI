"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface TextareaProps extends React.ComponentProps<"textarea"> {
  maxCount?: number;
  showCount?: boolean;
  markdown?: boolean;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inlineMarkdownToHtml(text: string): string {
  const escaped = escapeHtml(text);
  return escaped
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

function markdownToHtml(md: string): string {
  const normalized = md.replace(/\r\n/g, "\n");
  if (!normalized.trim()) return "";

  const lines = normalized.split("\n");
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const t = raw.trim();

    if (!t) {
      out.push("<p><br></p>");
      i++;
      continue;
    }

    if (t.startsWith("### ")) {
      out.push(`<h3>${inlineMarkdownToHtml(t.slice(4))}</h3>`);
      i++;
      continue;
    }
    if (t.startsWith("## ")) {
      out.push(`<h2>${inlineMarkdownToHtml(t.slice(3))}</h2>`);
      i++;
      continue;
    }
    if (t.startsWith("# ")) {
      out.push(`<h1>${inlineMarkdownToHtml(t.slice(2))}</h1>`);
      i++;
      continue;
    }

    if (/^[-*]\s+/.test(t)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (/^[-*]\s+/.test(cur)) {
          items.push(`<li>${inlineMarkdownToHtml(cur.replace(/^[-*]\s+/, ""))}</li>`);
          i++;
        } else if (cur === "" && i + 1 < lines.length && /^[-*]\s+/.test(lines[i + 1].trim())) {
          i++;
        } else {
          break;
        }
      }
      out.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    if (/^(?:\d+|[০-৯]+)[.)]\s+/.test(t)) {
      const items: string[] = [];
      let hasBangla = /[০-৯]|[\u0980-\u09FF]/.test(t);
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (/^(?:\d+|[০-৯]+)[.)]\s+/.test(cur)) {
          if (/[০-৯]|[\u0980-\u09FF]/.test(cur)) hasBangla = true;
          items.push(`<li>${inlineMarkdownToHtml(cur.replace(/^(?:\d+|[০-৯]+)[.)]\s+/, ""))}</li>`);
          i++;
        } else if (cur === "" && i + 1 < lines.length && /^(?:\d+|[০-৯]+)[.)]\s+/.test(lines[i + 1].trim())) {
          i++;
        } else {
          break;
        }
      }
      out.push(`<ol${hasBangla ? ' class="bn-ol" style="list-style-type: bengali;"' : ""}>${items.join("")}</ol>`);
      continue;
    }

    out.push(`<p>${inlineMarkdownToHtml(raw)}</p>`);
    i++;
  }

  return out.join("");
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
            "[&_h1]:mb-1.5 [&_h1]:text-lg [&_h1]:font-bold [&_h1]:text-white",
            "[&_h2]:mb-1.5 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-white",
            "[&_h3]:mb-1 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:text-white",
            "[&_strong]:font-semibold [&_strong]:text-white",
            "[&_em]:italic [&_em]:text-slate-200",
            "[&_code]:rounded [&_code]:bg-white/10 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_code]:text-indigo-200",
            "[&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5",
            "[&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5",
            "[&_ol.bn-ol]:[list-style-type:bengali]",
            "[&_p]:my-1",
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
