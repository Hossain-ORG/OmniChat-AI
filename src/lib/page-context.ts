/**
 * Page URL / title come from the merchant's website (document.title, location.href) and are fully
 * controllable by whoever calls the widget API. They reach the AI prompt, so they are normalized
 * here and are always quoted in the prompt as data, never as instructions.
 */

const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028\u2029\u202A-\u202E\u2066-\u2069\uFEFF]/g;

/** Single line, no control / bidi characters, collapsed whitespace, at most `max` chars. */
export function sanitizePageTitle(raw: string | undefined | null, max = 200): string | undefined {
  if (typeof raw !== "string") return undefined;
  const clean = raw.replace(CONTROL_CHARS, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();
  return clean || undefined;
}

/** Only absolute http(s) URLs, without credentials or fragment; anything else is dropped. */
export function sanitizePageUrl(raw: string | undefined | null, max = 500): string | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return undefined;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
  url.username = "";
  url.password = "";
  url.hash = "";
  const out = url.toString();
  return out.length <= max ? out : undefined;
}

/** Quote an untrusted value for the prompt: JSON string escaping keeps it on one line and inert. */
export function quoteForPrompt(value: string): string {
  return JSON.stringify(value);
}
