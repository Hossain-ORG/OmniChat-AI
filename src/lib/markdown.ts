function escapeHtml(text: string): string {
  return text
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

/** Converts simple markdown (headings, lists, bold/italic/code, paragraphs) into sanitized HTML. */
export function markdownToHtml(md: string): string {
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

export const MARKDOWN_PROSE_CLASSES = [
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
] as const;
