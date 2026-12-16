// Generates src/app/theme-light.css: the light theme for the panels.
// The UI was built dark-first with fixed colour classes (text-white, bg-white/[0.03], text-slate-300…),
// so light mode re-maps exactly the classes the code uses, under `html.light`.
// Run after adding new colour classes:  node scripts/gen-light-theme.mjs
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import colors from "tailwindcss/colors.js";

const BRAND = { 50: "#EBF2FF", 100: "#D6E4FF", 200: "#ADC8FF", 300: "#7FA6FF", 400: "#4F80FF", 500: "#1F5BFF", 600: "#0A3FF0", 700: "#0832C4", 800: "#0B2A99" };
// Pick the names we use (spreading the whole module trips Tailwind's deprecated-name warnings).
const NAMES = ["red", "rose", "pink", "fuchsia", "purple", "violet", "blue", "sky", "cyan", "teal", "emerald", "green", "lime", "yellow", "amber", "orange", "slate", "gray", "zinc"];
const palette = { ...Object.fromEntries(NAMES.map((n) => [n, colors[n]])), brand: BRAND, indigo: BRAND };

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|css)$/.test(f) && !p.endsWith("theme-light.css")) out.push(readFileSync(p, "utf8"));
  }
  return out;
}
const source = walk("src").join("\n");
const VARIANTS = "(?:(?:hover|focus|focus-visible|group-hover|active|placeholder|data-\\[state=(?:open|active|checked|selected)\\]):)?";
const used = new Set(source.match(new RegExp(`${VARIANTS}(?:text|bg|border|border-[trblxy]|divide|ring|from|via|to|placeholder|fill|stroke)-[a-z0-9#\\[\\].\\/-]+`, "g")) ?? []);

const esc = (cls) => cls.replace(/([:/\[\].#=])/g, "\\$1");
function selector(cls) {
  const m = cls.match(/^((?:[a-z-]+|data-\[state=[a-z]+\]):)?(.*)$/);
  const variant = m[1]?.slice(0, -1);
  const base = `.${esc(cls)}`;
  if (!variant) return base;
  if (variant === "hover") return `${base}:hover`;
  if (variant === "focus") return `${base}:focus`;
  if (variant === "focus-visible") return `${base}:focus-visible`;
  if (variant === "active") return `${base}:active`;
  if (variant === "group-hover") return `.group:hover ${base}`;
  if (variant === "placeholder") return `${base}::placeholder`;
  if (variant.startsWith("data-")) return `${base}[data-state="${variant.match(/=([a-z]+)/)[1]}"]`;
  return base;
}
const bareOf = (cls) => cls.replace(/^((?:[a-z-]+|data-\[state=[a-z]+\]):)/, "");
const alphaOf = (s) => {
  if (!s) return 1;
  const v = s.startsWith("[") ? Number(s.slice(1, -1)) : Number(s) / 100;
  return Number.isFinite(v) ? v : 1;
};
const rgba = (hex, a) => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16);
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${+a.toFixed(3)})`;
};

const INK = "#0f172a";
const rules = [];
const add = (cls, decl) => rules.push(`html.light ${selector(cls)} { ${decl} }`);

// Dark surfaces written as hex → light surfaces.
const DARK_HEX = ["#0d111d", "#0b0d14", "#151826", "#151b2c", "#111", "#111111", "#2c2f35", "#3a3b3c", "#06070b", "#07080d", "#0c0e16", "#0a0d16", "#10131f", "#161a26", "#1c2030", "#242526", "#18191a"];
const isDarkHex = (h) => DARK_HEX.includes(h.toLowerCase());

for (const cls of used) {
  const bare = bareOf(cls);
  let m;
  // white with alpha → ink with alpha
  if ((m = bare.match(/^(bg|border|border-[trblxy]|divide|ring)-white\/(\[[0-9.]+\]|\d+)$/))) {
    const a = alphaOf(m[2]);
    const prop = m[1];
    // Near-solid white (a white pill or thumb) stays white.
    if (a >= 0.5) continue;
    if (prop === "bg") add(cls, `background-color: ${rgba(INK, Math.min(0.1, a * 0.9 + 0.01))} !important;`);
    else if (prop === "ring") add(cls, `--tw-ring-color: ${rgba(INK, Math.min(0.2, a + 0.04))} !important;`);
    else if (prop === "divide") rules.push(`html.light ${selector(cls)} > :not([hidden]) ~ :not([hidden]) { border-color: ${rgba(INK, Math.min(0.16, a + 0.04))} !important; }`);
    else add(cls, `border-color: ${rgba(INK, Math.min(0.18, a * 0.9 + 0.05))} !important;`);
    continue;
  }
  // slate text
  if ((m = bare.match(/^text-slate-(\d{2,3})$/))) {
    const map = { 50: "#0f172a", 100: "#1e293b", 200: "#334155", 300: "#475569", 400: "#64748b", 500: "#64748b" };
    if (map[m[1]]) add(cls, `color: ${map[m[1]]} !important;`);
    continue;
  }
  // light coloured text (made for dark backgrounds) → deeper shade
  if ((m = bare.match(/^text-([a-z]+)-(50|100|200|300|400)(?:\/(\[[0-9.]+\]|\d+))?$/)) && palette[m[1]] && m[1] !== "slate") {
    const shade = Number(m[2]) <= 300 ? 700 : 600;
    const hex = palette[m[1]][shade];
    if (hex) add(cls, `color: ${m[3] ? rgba(hex, Math.max(0.6, alphaOf(m[3]))) : hex} !important;`);
    continue;
  }
  // dark hex surfaces
  if ((m = bare.match(/^bg-\[(#[0-9a-fA-F]{3,6})\](?:\/(\[[0-9.]+\]|\d+))?$/)) && isDarkHex(m[1])) {
    add(cls, `background-color: ${m[2] ? `rgb(255 255 255 / ${Math.max(0.8, alphaOf(m[2]))})` : "#ffffff"} !important;`);
    continue;
  }
  if ((m = bare.match(/^border-\[(#[0-9a-fA-F]{3,6})\]$/)) && isDarkHex(m[1])) {
    add(cls, `border-color: #ffffff !important;`);
    continue;
  }
  if ((m = bare.match(/^(from|via|to)-\[(#[0-9a-fA-F]{3,6})\]$/)) && isDarkHex(m[2])) {
    const v = m[1] === "to" ? "--tw-gradient-to: #ffffff var(--tw-gradient-to-position) !important;" : m[1] === "from" ? "--tw-gradient-from: #ffffff var(--tw-gradient-from-position) !important; --tw-gradient-to: rgb(255 255 255 / 0) var(--tw-gradient-to-position) !important;" : "--tw-gradient-to: rgb(255 255 255 / 0) var(--tw-gradient-to-position) !important; --tw-gradient-stops: var(--tw-gradient-from), #ffffff var(--tw-gradient-via-position), var(--tw-gradient-to) !important;";
    add(cls, v);
    continue;
  }
  // pale link blues made for dark backgrounds
  if ((m = bare.match(/^text-\[(#[0-9a-fA-F]{6})\]$/))) {
    const MAP = { "#7db4ff": "#1f5bff", "#8cc4ff": "#1f5bff", "#4c9dff": "#0a7cff", "#e4e6eb": "#1c1e21", "#b0b3b8": "#65676b", "#ff7aa8": "#db2763", "#a78bff": "#6d28d9" };
    const to = MAP[m[1].toLowerCase()];
    if (to) add(cls, `color: ${to} !important;`);
  }
}

// Bright surfaces keep white text; everything else that was white text becomes ink.
const KEEP_WHITE = [
  '[class*="bg-gradient"]',
  '[class*="bg-primary"]',
  '[class*="bg-destructive"]',
  '[class*="bg-black"]',
  '[class*="bg-[#0a7cff]"]', '[class*="bg-[#0A7CFF]"]', '[class*="bg-[#1f5bff]"]', '[class*="bg-[#1877F2]"]', '[class*="bg-[#9b1cff]"]',
  '[class*="bg-[#ff4f8b]"]', '[class*="bg-[#10b981]"]', '[class*="bg-[#f59e0b]"]', '[class*="bg-[#e24d8b]"]', '[class*="bg-[#0ea5e9]"]',
  ...["red", "rose", "pink", "fuchsia", "purple", "violet", "indigo", "blue", "sky", "cyan", "teal", "emerald", "green", "amber", "orange", "brand"].flatMap((c) => [
    `[class~="bg-${c}-500"]`, `[class*="bg-${c}-500/9"]`, `[class*="bg-${c}-500/8"]`, `[class*="bg-${c}-600"]`, `[class*="bg-${c}-700"]`,
  ]),
  '[class*="hm-grad-bg"]',
  ".keep-white",
].join(", ");
const whiteTexts = [...used].filter((c) => bareOf(c) === "text-white");
for (const cls of whiteTexts) {
  rules.push(`html.light ${selector(cls)}:not(${KEEP_WHITE}) { color: hsl(var(--foreground)) !important; }`);
}
// …except inside a solid brand chip or button whose white text sits on a child element.
rules.push(`html.light :is(.keep-white, .keep-white *) { color: #fff !important; }`);
rules.push(`html.light .chart-grid { stroke: rgb(15 23 42 / 0.08); }`, `html.light .chart-cursor { stroke: rgb(15 23 42 / 0.3); }`);
// Soft black wells (code boxes, image frames) read as grey smudges on white: make them a light tint.
for (const n of ["40"]) rules.push(`html.light .bg-black\\/${n} { background-color: rgb(15 23 42 / 0.05) !important; }`);

const header = `/* GENERATED by scripts/gen-light-theme.mjs — do not edit by hand; re-run the script. */
/* Light theme for the panels: html.light is set by the theme switcher (see src/lib/theme.ts). */

html.light {
  color-scheme: light;
  --background: 220 23% 97%;
  --foreground: 224 32% 12%;
  --card: 0 0% 100%;
  --card-foreground: 224 32% 12%;
  --popover: 0 0% 100%;
  --popover-foreground: 224 32% 12%;
  --primary: 214 100% 48%;
  --primary-foreground: 0 0% 100%;
  --secondary: 220 18% 93%;
  --secondary-foreground: 224 30% 18%;
  --muted: 220 18% 95%;
  --muted-foreground: 220 10% 40%;
  --accent: 220 18% 93%;
  --accent-foreground: 224 32% 12%;
  --border: 220 15% 87%;
  --input: 220 15% 84%;
  --ring: 214 100% 50%;
  --sidebar: 0 0% 100%;
  --sidebar-foreground: 224 32% 14%;
  --sidebar-muted: 220 10% 42%;
  --sidebar-accent: 220 18% 94%;
  --sidebar-border: 220 15% 89%;
}
html.light body { background-color: hsl(var(--background)); }
html.light .app-card {
  background: #ffffff;
  box-shadow: 0 1px 2px rgb(15 23 42 / 0.04), 0 8px 24px -16px rgb(15 23 42 / 0.12);
}
html.light .app-backdrop {
  background:
    radial-gradient(900px 500px at 15% -10%, rgb(31 91 255 / 0.07), transparent 60%),
    radial-gradient(800px 500px at 100% 0%, rgb(139 92 255 / 0.06), transparent 60%);
}
html.light .glass, html.light .hm-card {
  background: #ffffff;
  border-color: rgb(15 23 42 / 0.08);
  box-shadow: 0 8px 24px -16px rgb(15 23 42 / 0.14);
}
html.light .scrollbar-dark::-webkit-scrollbar-thumb { background: rgb(15 23 42 / 0.15); }
html.light ::selection { background: rgb(31 91 255 / 0.2); color: inherit; }

/* Shown in one theme only (the logo). */
html.light .theme-dark-only { display: none !important; }
html:not(.light) .theme-light-only { display: none !important; }
`;

writeFileSync("src/app/theme-light.css", `${header}\n${rules.sort().join("\n")}\n`);
console.log(`theme-light.css: ${rules.length} rules from ${used.size} colour classes`);
