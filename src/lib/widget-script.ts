/**
 * Vanilla JS chat widget served at /widget.js. Embed with:
 *   <script src="https://YOUR_APP/widget.js" data-key="pk_xxx" async></script>
 * Optional attributes: data-title, data-greeting, data-color (any CSS color), data-logo (https image URL;
 * defaults to the shop logo from business settings), data-position (left|right), data-api.
 *
 * The widget renders inside a Shadow DOM (no CSS conflicts with the host page), keeps a
 * per-browser visitor id in localStorage, and polls for human-agent replies while open.
 * All message text is rendered with textContent (no HTML injection).
 *
 * Fonts: Bangla text uses Hind Siliguri; digits (Bangla and English) use Anek Bangla, served from
 * /widget/anek-bangla-digits.woff2. @font-face rules do not work inside a shadow root, so both are
 * registered on the host document under widget-specific family names.
 */
export const WIDGET_SCRIPT = String.raw`(function () {
  "use strict";
  if (window.__omnichatWidgetLoaded) return;
  window.__omnichatWidgetLoaded = true;

  var script = document.currentScript || document.querySelector('script[src*="widget.js"][data-key]');
  if (!script) return;
  var key = script.getAttribute("data-key");
  if (!key) { console.warn("[Aialap] Missing data-key attribute on widget script."); return; }

  var apiBase = (script.getAttribute("data-api") || new URL(script.src, window.location.href).origin).replace(/\/+$/, "");
  var color = parseColor(script.getAttribute("data-color"));
  var title = script.getAttribute("data-title") || "আমাদের সাথে চ্যাট করুন";
  var greeting = script.getAttribute("data-greeting") || "আসসালামু আলাইকুম! 👋\nকীভাবে আপনাকে সাহায্য করতে পারি?";
  var position = script.getAttribute("data-position") === "left" ? "left" : "right";

  /**
   * data-color accepts any CSS color: #hex, rgb()/rgba(), hsl(), named colors ("crimson"), and the
   * shorthands "255, 87, 34" / "255 87 34" (RGB numbers) or "ff5722" (hex without #).
   */
  function parseColor(raw) {
    var c = String(raw || "").trim();
    if (!c || c.length > 80) return "#1f5bff";
    if (/^[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(c)) c = "#" + c;
    var trio = c.match(/^(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})$/);
    if (trio) c = "rgb(" + trio[1] + ", " + trio[2] + ", " + trio[3] + ")";
    var ok = false;
    try { ok = !!(window.CSS && CSS.supports && CSS.supports("color", c)); } catch (e) { ok = false; }
    if (!ok) ok = /^#[0-9a-fA-F]{3,8}$/.test(c);
    return ok ? c : "#1f5bff";
  }

  /** Relative luminance (0 = black, 1 = white) of any CSS color, or null if the browser cannot tell. */
  function luminanceOf(c) {
    try {
      var probe = document.createElement("span");
      probe.style.color = c;
      probe.style.display = "none";
      document.body.appendChild(probe);
      var v = window.getComputedStyle(probe).color;
      document.body.removeChild(probe);
      var m = /^rgba?\(/.test(v) ? v.match(/[\d.]+/g) : null;
      if (!m || m.length < 3) return null;
      var ch = [+m[0], +m[1], +m[2]].map(function (x) {
        x = x / 255;
        return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    } catch (e) { return null; }
  }

  var storageKey = "omnichat_visitor_" + key;
  var visitorId = null;
  try { visitorId = window.localStorage.getItem(storageKey); } catch (e) {}
  if (!visitorId) {
    visitorId = "v_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    try { window.localStorage.setItem(storageKey, visitorId); } catch (e) {}
  }

  // ---- Fonts (registered on the host page; see note at the top of the file) ----
  (function loadFonts() {
    var head = document.head || document.documentElement;
    if (!document.getElementById("aialap-widget-fonts")) {
      var link = document.createElement("link");
      link.id = "aialap-widget-fonts";
      link.rel = "stylesheet";
      link.href = "https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap";
      head.appendChild(link);
      var face = document.createElement("style");
      face.textContent =
        "@font-face{font-family:'Aialap Digits';src:url('" + apiBase + "/widget/anek-bangla-digits.woff2') format('woff2');" +
        "font-weight:400 700;font-style:normal;font-display:swap;unicode-range:U+0030-0039,U+09E6-09EF;}";
      head.appendChild(face);
    }
  })();

  var FONT = "'Aialap Digits', 'Hind Siliguri', 'Noto Sans Bengali', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  var side = position;

  var css = [
    ":host { all: initial; }",
    "* { box-sizing: border-box; font-family: " + FONT + "; -webkit-font-smoothing: antialiased; }",
    "button { font: inherit; }",

    // Launcher with cascading ripple waves
    ".oc-launch { position: fixed; bottom: 22px; " + side + ": 22px; z-index: 2147483000; width: 62px; height: 62px; }",
    ".oc-wave { position: absolute; inset: 0; border-radius: 50%; background: var(--oc-color); opacity: 0; pointer-events: none; animation: oc-wave 3s cubic-bezier(.2,.6,.35,1) infinite; }",
    ".oc-wave.w2 { animation-delay: 1s; }",
    ".oc-wave.w3 { animation-delay: 2s; }",
    "@keyframes oc-wave { 0% { transform: scale(1); opacity: .45; } 100% { transform: scale(1.9); opacity: 0; } }",
    ".oc-launch.open .oc-wave { display: none; }",
    ".oc-bubble { position: relative; width: 62px; height: 62px; border-radius: 50%; border: none; cursor: pointer; color: var(--oc-on); display: flex; align-items: center; justify-content: center;" +
      " background: var(--oc-color); background-image: linear-gradient(145deg, rgba(255,255,255,.28), rgba(255,255,255,0) 55%, rgba(0,0,0,.18));" +
      " box-shadow: 0 10px 28px rgba(15,23,42,.28), inset 0 1px 0 rgba(255,255,255,.35); transition: transform .25s cubic-bezier(.3,1.4,.5,1); }",
    ".oc-bubble:hover { transform: scale(1.07); }",
    ".oc-bubble:focus-visible { outline: 3px solid rgba(255,255,255,.9); outline-offset: 3px; }",
    ".oc-bubble svg { position: absolute; width: 30px; height: 30px; transition: transform .3s ease, opacity .2s ease; }",
    ".oc-ico-close { opacity: 0; transform: rotate(-90deg) scale(.6); }",
    ".oc-launch.open .oc-ico-chat { opacity: 0; transform: rotate(90deg) scale(.6); }",
    ".oc-launch.open .oc-ico-close { opacity: 1; transform: none; }",
    ".oc-dot { position: absolute; top: 2px; right: 2px; min-width: 18px; height: 18px; border-radius: 9px; background: #ef4444; border: 2px solid #fff; display: none; }",

    // Teaser bubble next to the launcher
    ".oc-teaser { position: fixed; bottom: 96px; " + side + ": 22px; z-index: 2147483000; max-width: 250px; background: #fff; color: #0f172a; border-radius: 16px; padding: 11px 34px 11px 14px;" +
      " font-size: 14px; line-height: 1.5; box-shadow: 0 12px 32px rgba(15,23,42,.18); cursor: pointer; display: none; animation: oc-pop .45s cubic-bezier(.3,1.4,.5,1) both; }",
    ".oc-teaser.show { display: block; }",
    ".oc-teaser b { color: var(--oc-ink); font-weight: 600; }",
    ".oc-teaser-x { position: absolute; top: 6px; right: 6px; width: 22px; height: 22px; border-radius: 50%; border: none; background: #f1f5f9; color: #64748b; cursor: pointer; font-size: 14px; line-height: 22px; padding: 0; }",

    // Panel
    ".oc-panel { position: fixed; bottom: 98px; " + side + ": 22px; width: 380px; max-width: calc(100vw - 28px); height: 600px; max-height: calc(100vh - 124px); background: #fff; border-radius: 22px;" +
      " box-shadow: 0 24px 64px rgba(15,23,42,.28); display: none; flex-direction: column; overflow: hidden; z-index: 2147483000; transform-origin: bottom " + side + "; }",
    ".oc-header, .oc-form, .oc-brand { flex-shrink: 0; }",
    ".oc-panel.open { display: flex; animation: oc-pop .32s cubic-bezier(.3,1.25,.5,1) both; }",
    "@keyframes oc-pop { from { opacity: 0; transform: translateY(14px) scale(.96); } to { opacity: 1; transform: none; } }",
    ".oc-header { position: relative; color: var(--oc-on); padding: 16px 16px 18px; display: flex; align-items: center; gap: 12px;" +
      " background: var(--oc-color); background-image: linear-gradient(135deg, rgba(255,255,255,.18), rgba(0,0,0,.22)); }",
    ".oc-avatar { position: relative; flex: 0 0 auto; width: 44px; height: 44px; display: none; }",
    ".oc-avatar.show { display: block; }",
    ".oc-avatar img { width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 50%; background: #fff; box-shadow: 0 0 0 2px rgba(255,255,255,.55), 0 4px 10px rgba(0,0,0,.12); }",
    // With a logo, the online dot sits on the logo's bottom-right corner instead of in the subtitle.
    ".oc-avatar .oc-live { position: absolute; right: -1px; bottom: 0; width: 13px; height: 13px; box-shadow: 0 0 0 2.5px #fff, 0 0 10px 2px rgba(34,255,110,.75); }",
    ".oc-header.has-logo .oc-sub .oc-live { display: none; }",
    ".oc-sub { display: flex !important; align-items: center; gap: 6px; }",
    ".oc-live { flex: 0 0 auto; width: 9px; height: 9px; border-radius: 50%; background: #1aff6b; box-shadow: 0 0 0 2px rgba(255,255,255,.85), 0 0 8px 2px rgba(34,255,110,.75); animation: oc-live 2s ease-in-out infinite; }",
    "@keyframes oc-live { 0%, 100% { filter: brightness(1.1); } 50% { filter: brightness(.8); } }",
    ".oc-head-text { flex: 1; min-width: 0; }",
    ".oc-head-text strong { display: block; font-size: 16px; font-weight: 600; line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }",
    ".oc-head-text small { display: block; font-size: 12.5px; opacity: .9; margin-top: 1px; }",
    ".oc-close { flex: 0 0 auto; width: 34px; height: 34px; border-radius: 50%; background: rgba(255,255,255,.16); border: none; color: var(--oc-on); cursor: pointer; display: flex; align-items: center; justify-content: center; transition: background .2s; }",
    ".oc-close:hover { background: rgba(255,255,255,.28); }",
    ".oc-close svg { width: 18px; height: 18px; }",

    // Messages
    ".oc-messages { flex: 1; overflow-y: auto; overflow-x: hidden; padding: 16px 14px; background: #f4f6fb; display: flex; flex-direction: column; gap: 10px; scroll-behavior: smooth; }",
    // Flex children must not shrink, or the card row collapses to just its scrollbar.
    ".oc-messages > * { flex-shrink: 0; }",
    ".oc-messages::-webkit-scrollbar { width: 6px; }",
    ".oc-messages::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 3px; }",
    ".oc-msg { max-width: 84%; padding: 10px 14px; border-radius: 18px; font-size: 14.5px; line-height: 1.6; white-space: pre-wrap; word-wrap: break-word; animation: oc-in .28s ease-out both; }",
    "@keyframes oc-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }",
    ".oc-msg.bot { background: #fff; color: #0f172a; align-self: flex-start; border-bottom-left-radius: 6px; box-shadow: 0 1px 2px rgba(15,23,42,.06), 0 0 0 1px rgba(15,23,42,.04); }",
    ".oc-msg.agent { background: #ecfdf5; color: #064e3b; align-self: flex-start; border-bottom-left-radius: 6px; box-shadow: 0 0 0 1px #a7f3d0; }",
    ".oc-msg.me { background: var(--oc-color); background-image: linear-gradient(135deg, rgba(255,255,255,.14), rgba(0,0,0,.08)); color: var(--oc-on); align-self: flex-end; border-bottom-right-radius: 6px; box-shadow: 0 4px 12px rgba(15,23,42,.12); }",
    ".oc-msg.note { align-self: center; max-width: 92%; background: #fff7ed; color: #9a3412; font-size: 12.5px; text-align: center; border-radius: 12px; padding: 7px 12px; }",
    ".oc-typing { align-self: flex-start; background: #fff; border-radius: 18px; border-bottom-left-radius: 6px; padding: 12px 16px; display: none; gap: 5px; box-shadow: 0 0 0 1px rgba(15,23,42,.04); }",
    ".oc-typing span { width: 7px; height: 7px; border-radius: 50%; background: #94a3b8; animation: oc-bounce 1.2s infinite ease-in-out; }",
    ".oc-typing span:nth-child(2) { animation-delay: .15s; }",
    ".oc-typing span:nth-child(3) { animation-delay: .3s; }",
    "@keyframes oc-bounce { 0%, 60%, 100% { transform: translateY(0); opacity: .5; } 30% { transform: translateY(-5px); opacity: 1; } }",

    // Composer
    ".oc-form { padding: 10px 12px 6px; background: #fff; border-top: 1px solid #eef2f7; }",
    ".oc-field { display: flex; align-items: flex-end; gap: 6px; background: #f4f6fb; border: 1.5px solid transparent; border-radius: 24px; padding: 5px 5px 5px 16px; transition: border-color .2s, background .2s, box-shadow .2s; }",
    ".oc-field:focus-within { background: #fff; border-color: var(--oc-color); box-shadow: 0 0 0 4px rgba(15,23,42,.05); }",
    ".oc-input { flex: 1; min-width: 0; border: none; background: transparent; padding: 8px 0; font-size: 14.5px; line-height: 1.45; color: #0f172a; outline: none; resize: none; max-height: 110px; }",
    ".oc-input::placeholder { color: #94a3b8; }",
    ".oc-send { flex: 0 0 auto; width: 40px; height: 40px; border-radius: 50%; border: none; cursor: pointer; color: var(--oc-on); display: flex; align-items: center; justify-content: center;" +
      " background: var(--oc-color); background-image: linear-gradient(135deg, rgba(255,255,255,.2), rgba(0,0,0,.12)); box-shadow: 0 4px 12px rgba(15,23,42,.18); transition: transform .15s, opacity .2s; }",
    ".oc-send:hover:not(:disabled) { transform: scale(1.06); }",
    ".oc-send:disabled { opacity: .45; cursor: not-allowed; box-shadow: none; }",
    ".oc-send svg { width: 19px; height: 19px; margin-left: -2px; }",
    ".oc-brand { text-align: center; font-size: 11px; color: #94a3b8; padding: 4px 0 8px; background: #fff; letter-spacing: .2px; }",

    // Product cards
    ".oc-cards-wrap { position: relative; align-self: stretch; margin: 0 -14px; animation: oc-in .32s ease-out both; }",
    ".oc-cards { display: flex; gap: 10px; overflow-x: auto; padding: 2px 14px 8px; scroll-snap-type: x mandatory; scroll-padding: 0 14px; scrollbar-width: none; scroll-behavior: smooth; }",
    ".oc-cards::-webkit-scrollbar { display: none; }",
    ".oc-card { flex: 0 0 196px; scroll-snap-align: start; background: #fff; border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 1px 3px rgba(15,23,42,.08), 0 0 0 1px rgba(15,23,42,.05); transition: transform .2s, box-shadow .2s; }",
    ".oc-card:hover { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(15,23,42,.12), 0 0 0 1px rgba(15,23,42,.05); }",
    ".oc-card-media { position: relative; display: block; height: 150px; background: #f1f5f9; overflow: hidden; }",
    ".oc-card-media img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform .35s; }",
    ".oc-card:hover .oc-card-media img { transform: scale(1.04); }",
    ".oc-card-ph { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; color: #cbd5e1; }",
    ".oc-card-ph svg { width: 40px; height: 40px; }",
    ".oc-badge { position: absolute; top: 8px; left: 8px; font-size: 11px; font-weight: 600; padding: 3px 9px; border-radius: 999px; background: rgba(239,68,68,.95); color: #fff; }",
    ".oc-card-body { padding: 10px 12px 4px; display: flex; flex-direction: column; gap: 4px; flex: 1; }",
    ".oc-card-title { font-size: 13.5px; font-weight: 600; color: #0f172a; line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-height: 38px; text-decoration: none; }",
    "a.oc-card-title:hover { color: var(--oc-ink); }",
    ".oc-card-price { font-size: 16px; font-weight: 700; color: var(--oc-ink); line-height: 1.3; }",
    ".oc-card-sub { font-size: 12px; color: #64748b; }",
    ".oc-card-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 8px 12px 12px; }",
    ".oc-card-actions-one { grid-template-columns: 1fr; }",
    ".oc-btn { display: flex; align-items: center; justify-content: center; gap: 4px; height: 34px; border-radius: 10px; font-size: 12.5px; font-weight: 600; cursor: pointer; text-decoration: none; white-space: nowrap; min-width: 0; overflow: hidden; transition: background .2s, color .2s, opacity .2s; }",
    ".oc-btn-ghost { border: 1.5px solid var(--oc-color); color: var(--oc-ink); background: #fff; }",
    ".oc-btn-ghost:hover { background: var(--oc-color); color: var(--oc-on); }",
    ".oc-btn-main { border: none; color: var(--oc-on); background: var(--oc-color); }",
    ".oc-btn-main:hover { opacity: .9; }",
    ".oc-btn:disabled { opacity: .45; cursor: not-allowed; }",
    ".oc-btn svg { width: 13px; height: 13px; }",
    ".oc-nav { position: absolute; top: 62px; width: 32px; height: 32px; border-radius: 50%; border: none; background: #fff; color: #0f172a; cursor: pointer; display: none; align-items: center; justify-content: center; box-shadow: 0 4px 14px rgba(15,23,42,.2); z-index: 1; }",
    ".oc-nav svg { width: 16px; height: 16px; }",
    ".oc-nav.prev { left: 6px; } .oc-nav.next { right: 6px; }",
    ".oc-nav.show { display: flex; }",

    ".oc-photos { align-self: flex-start; display: flex; flex-wrap: wrap; gap: 6px; max-width: 84%; }",
    ".oc-photos a { display: block; }",
    ".oc-photos img { width: 100px; height: 100px; object-fit: cover; border-radius: 12px; display: block; box-shadow: 0 0 0 1px rgba(15,23,42,.06); }",
    ".oc-quick { align-self: flex-end; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; max-width: 92%; animation: oc-in .3s ease-out both; }",
    ".oc-chip { border: 1.5px solid var(--oc-color); color: var(--oc-ink); background: #fff; border-radius: 999px; padding: 6px 13px; font-size: 13px; font-weight: 500; cursor: pointer; transition: background .2s, color .2s; }",
    ".oc-chip:hover { background: var(--oc-color); color: var(--oc-on); }",

    // Links, files and voice inside messages
    ".oc-msg a.oc-link { color: var(--oc-ink); text-decoration: underline; text-underline-offset: 2px; word-break: break-all; }",
    ".oc-msg.me a.oc-link { color: inherit; }",
    ".oc-photos.me, .oc-files.me, .oc-audios.me { align-self: flex-end; justify-content: flex-end; }",
    ".oc-photos.one img { width: 220px; height: auto; max-height: 260px; object-fit: cover; }",
    ".oc-files, .oc-audios { align-self: flex-start; display: flex; flex-direction: column; gap: 6px; max-width: 84%; animation: oc-in .28s ease-out both; }",
    ".oc-file { display: flex; align-items: center; gap: 10px; background: #fff; border-radius: 14px; padding: 9px 12px 9px 9px; text-decoration: none; color: #0f172a; box-shadow: 0 1px 2px rgba(15,23,42,.06), 0 0 0 1px rgba(15,23,42,.06); transition: box-shadow .2s; min-width: 0; }",
    ".oc-file:hover { box-shadow: 0 6px 16px rgba(15,23,42,.1), 0 0 0 1px var(--oc-color); }",
    ".oc-file-ico { flex: 0 0 auto; width: 38px; height: 38px; border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 10.5px; font-weight: 700; letter-spacing: .3px; color: #fff; background: #64748b; }",
    ".oc-file-ico.pdf { background: #ef4444; } .oc-file-ico.doc { background: #2563eb; } .oc-file-ico.sheet { background: #16a34a; } .oc-file-ico.slide { background: #ea580c; } .oc-file-ico.zip { background: #7c3aed; } .oc-file-ico.video { background: #0f172a; }",
    ".oc-file-text { min-width: 0; display: flex; flex-direction: column; }",
    ".oc-file-name { font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 200px; }",
    ".oc-file-sub { font-size: 12px; color: #64748b; }",
    ".oc-audios audio { width: 250px; max-width: 100%; height: 40px; }",

    "@media (max-width: 480px) {",
    "  .oc-panel { inset: 0; width: 100%; max-width: 100%; height: 100%; max-height: 100%; border-radius: 0; }",
    "  .oc-launch.open { display: none; }",
    "}",
    "@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } .oc-wave { display: none; } }"
  ].join("\n");

  var host = document.createElement("div");
  host.id = "omnichat-widget";
  host.style.setProperty("--oc-color", color);
  document.body.appendChild(host);
  // Pick readable colors for any brand color: dark text on light colors (yellow, mint...), and a
  // darker shade of the brand for brand-colored text on white (prices, links, outline buttons).
  (function deriveColors() {
    var lum = luminanceOf(color);
    var light = lum !== null && lum > 0.4;
    host.style.setProperty("--oc-on", light ? "#0f172a" : "#ffffff");
    var mixOk = false;
    try { mixOk = !!(window.CSS && CSS.supports("color", "color-mix(in srgb, red 50%, black)")); } catch (e) {}
    var ink = color;
    if (lum !== null && lum > 0.22) ink = mixOk ? "color-mix(in srgb, " + color + " " + (light ? 45 : 70) + "%, #0f172a)" : "#0f172a";
    host.style.setProperty("--oc-ink", ink);
  })();
  var root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;

  var style = document.createElement("style");
  style.textContent = css;
  root.appendChild(style);

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function svg(markup, className) {
    var wrap = document.createElement("span");
    wrap.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' +
      (className ? ' class="' + className + '"' : "") + ">" + markup + "</svg>";
    return wrap.firstChild;
  }

  var ICON_CHAT = '<path d="M12 3C6.98 3 3 6.58 3 11c0 2.13.94 4.07 2.48 5.5L5 21l4.36-2.02c.84.21 1.72.32 2.64.32 5.02 0 9-3.58 9-8.15S17.02 3 12 3z" fill="currentColor" stroke="none"/>' +
    '<circle cx="8.2" cy="11" r="1.25" style="fill:var(--oc-color)" stroke="none"/><circle cx="12" cy="11" r="1.25" style="fill:var(--oc-color)" stroke="none"/><circle cx="15.8" cy="11" r="1.25" style="fill:var(--oc-color)" stroke="none"/>';
  var ICON_X = '<path d="M18 6 6 18M6 6l12 12"/>';
  var ICON_CHEVRON_DOWN = '<path d="m6 9 6 6 6-6"/>';
  var ICON_SEND = '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7z"/>';
  var ICON_LEFT = '<path d="m15 18-6-6 6-6"/>';
  var ICON_RIGHT = '<path d="m9 18 6-6-6-6"/>';
  var ICON_EXTERNAL = '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>';
  var ICON_BAG = '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>';

  // ---- Launcher ----
  var launch = el("div", "oc-launch");
  launch.appendChild(el("span", "oc-wave"));
  launch.appendChild(el("span", "oc-wave w2"));
  launch.appendChild(el("span", "oc-wave w3"));
  var bubble = el("button", "oc-bubble");
  bubble.type = "button";
  bubble.setAttribute("aria-label", "চ্যাট খুলুন");
  bubble.appendChild(svg(ICON_CHAT, "oc-ico-chat"));
  bubble.appendChild(svg(ICON_X, "oc-ico-close"));
  var dot = el("span", "oc-dot");
  bubble.appendChild(dot);
  launch.appendChild(bubble);

  var teaser = el("div", "oc-teaser");
  teaser.setAttribute("role", "button");
  var teaserText = el("span");
  teaserText.appendChild(document.createTextNode("👋 কোনো প্রশ্ন আছে? "));
  teaserText.appendChild(el("b", null, "আমাদের সাথে চ্যাট করুন"));
  teaser.appendChild(teaserText);
  var teaserClose = el("button", "oc-teaser-x", "×");
  teaserClose.type = "button";
  teaserClose.setAttribute("aria-label", "বন্ধ করুন");
  teaser.appendChild(teaserClose);

  // ---- Panel ----
  var panel = el("div", "oc-panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", title);
  var header = el("div", "oc-header");
  // Shop logo: shown only when one exists (data-logo, or the logo from business settings).
  var avatar = el("div", "oc-avatar");
  var LOGO_KEY = "aialap_logo_" + key;
  function setLogo(url) {
    if (!isHttps(url)) return;
    if (avatar.getAttribute("data-src") === url) return;
    avatar.setAttribute("data-src", url);
    avatar.textContent = "";
    var img = el("img");
    img.alt = title;
    img.onload = function () { avatar.classList.add("show"); header.classList.add("has-logo"); };
    img.onerror = function () { avatar.classList.remove("show"); header.classList.remove("has-logo"); };
    img.src = url;
    avatar.appendChild(img);
    avatar.appendChild(el("span", "oc-live"));
  }
  var logoAttr = script.getAttribute("data-logo");
  var cachedLogo = null;
  try { cachedLogo = window.localStorage.getItem(LOGO_KEY); } catch (e) {}
  setLogo(logoAttr || cachedLogo);
  var headerText = el("div", "oc-head-text");
  headerText.appendChild(el("strong", null, title));
  var sub = el("small", "oc-sub");
  sub.appendChild(el("span", "oc-live"));
  sub.appendChild(document.createTextNode("AI অ্যাসিস্ট্যান্ট · সাথে সাথেই উত্তর দেয়"));
  headerText.appendChild(sub);
  var closeBtn = el("button", "oc-close");
  closeBtn.type = "button";
  closeBtn.setAttribute("aria-label", "চ্যাট বন্ধ করুন");
  closeBtn.appendChild(svg(ICON_CHEVRON_DOWN));
  header.appendChild(avatar);
  header.appendChild(headerText);
  header.appendChild(closeBtn);

  var list = el("div", "oc-messages");
  list.setAttribute("aria-live", "polite");
  var typing = el("div", "oc-typing");
  typing.appendChild(el("span"));
  typing.appendChild(el("span"));
  typing.appendChild(el("span"));
  var form = el("form", "oc-form");
  var field = el("div", "oc-field");
  var input = el("textarea", "oc-input");
  input.setAttribute("rows", "1");
  input.setAttribute("placeholder", "আপনার মেসেজ লিখুন…");
  input.setAttribute("aria-label", "মেসেজ");
  input.setAttribute("maxlength", "2000");
  var sendBtn = el("button", "oc-send");
  sendBtn.type = "submit";
  sendBtn.setAttribute("aria-label", "পাঠান");
  sendBtn.appendChild(svg(ICON_SEND));
  field.appendChild(input);
  field.appendChild(sendBtn);
  form.appendChild(field);

  panel.appendChild(header);
  panel.appendChild(list);
  panel.appendChild(form);
  panel.appendChild(el("div", "oc-brand", "Powered by Aialap"));
  root.appendChild(teaser);
  root.appendChild(launch);
  root.appendChild(panel);

  var seen = {};
  var lastTimestamp = null;
  var isOpen = false;
  var sending = false;
  var pollTimer = null;

  function scrollToBottom() { list.scrollTop = list.scrollHeight; }

  var BN_DIGITS = "০১২৩৪৫৬৭৮৯";
  function bnDigits(s) { return String(s).replace(/[0-9]/g, function (d) { return BN_DIGITS.charAt(+d); }); }

  var quickRow = null;
  function clearQuickReplies() {
    if (quickRow && quickRow.parentNode) quickRow.parentNode.removeChild(quickRow);
    quickRow = null;
  }
  function isHttps(u) { return typeof u === "string" && /^https:\/\//i.test(u); }
  function isPageUrl(u) { return typeof u === "string" && /^https?:\/\/\S+$/i.test(u); }

  function renderCards(cards) {
    var wrap = el("div", "oc-cards-wrap");
    var row = el("div", "oc-cards");
    for (var i = 0; i < cards.length; i++) {
      (function (c) {
        var isService = c.kind === "SERVICE";
        var outOfStock = !isService && c.inStock === false;
        var url = isPageUrl(c.url) ? c.url : null;
        var card = el("div", "oc-card");

        var media = el(url ? "a" : "div", "oc-card-media");
        if (url) { media.href = url; media.target = "_blank"; media.rel = "noopener noreferrer"; media.setAttribute("aria-label", c.title); }
        if (isHttps(c.imageUrl)) {
          var img = el("img");
          img.src = c.imageUrl;
          img.alt = c.title || "";
          img.loading = "lazy";
          media.appendChild(img);
        } else {
          var ph = el("div", "oc-card-ph");
          ph.appendChild(svg(ICON_BAG));
          media.appendChild(ph);
        }
        if (outOfStock) media.appendChild(el("span", "oc-badge", "স্টক শেষ"));
        card.appendChild(media);

        var body = el("div", "oc-card-body");
        var titleEl = el(url ? "a" : "div", "oc-card-title", c.title);
        if (url) { titleEl.href = url; titleEl.target = "_blank"; titleEl.rel = "noopener noreferrer"; }
        titleEl.title = c.title || "";
        body.appendChild(titleEl);
        var price = String(c.priceText || "").replace(/^\s*(দাম|ফি)\s*/, "");
        if (price) body.appendChild(el("div", "oc-card-price", bnDigits(price)));
        if (c.duration) body.appendChild(el("div", "oc-card-sub", "⏱ " + bnDigits(c.duration)));
        card.appendChild(body);

        var actions = el("div", "oc-card-actions");
        var details;
        if (url) {
          details = el("a", "oc-btn oc-btn-ghost", "বিস্তারিত");
          details.href = url;
          details.target = "_blank";
          details.rel = "noopener noreferrer";
          details.appendChild(svg(ICON_EXTERNAL));
        } else {
          details = el("button", "oc-btn oc-btn-ghost", "বিস্তারিত");
          details.type = "button";
          details.addEventListener("click", function () { sendText(c.title + " সম্পর্কে বিস্তারিত জানতে চাই"); });
        }
        // Main button: the merchant's text from Settings; null = they turned it off. Older replies
        // (no "action" field) get the default.
        var label = c.action === null ? null : (c.action || (isService ? "বুক করতে চাই" : "এটি নিতে চাই"));
        actions.appendChild(details);
        if (label) {
          var order = el("button", "oc-btn oc-btn-main", label);
          order.type = "button";
          if (outOfStock) order.disabled = true;
          order.addEventListener("click", function () { sendText(label + ": " + c.title); });
          actions.appendChild(order);
        } else {
          actions.className += " oc-card-actions-one";
        }
        card.appendChild(actions);
        row.appendChild(card);
      })(cards[i]);
    }
    wrap.appendChild(row);

    // Arrow buttons for mouse users; shown only when there is more to scroll.
    var prev = el("button", "oc-nav prev");
    prev.type = "button";
    prev.setAttribute("aria-label", "আগের পণ্য");
    prev.appendChild(svg(ICON_LEFT));
    var next = el("button", "oc-nav next");
    next.type = "button";
    next.setAttribute("aria-label", "পরের পণ্য");
    next.appendChild(svg(ICON_RIGHT));
    function updateNav() {
      prev.classList.toggle("show", row.scrollLeft > 4);
      next.classList.toggle("show", row.scrollLeft + row.clientWidth < row.scrollWidth - 4);
    }
    prev.addEventListener("click", function () { row.scrollBy({ left: -206, behavior: "smooth" }); });
    next.addEventListener("click", function () { row.scrollBy({ left: 206, behavior: "smooth" }); });
    row.addEventListener("scroll", updateNav, { passive: true });
    wrap.appendChild(prev);
    wrap.appendChild(next);

    list.insertBefore(wrap, typing);
    setTimeout(updateNav, 60);
    setTimeout(updateNav, 600);
  }

  // ---- Links, files, photos and voice inside messages ----
  var URL_RE = /https?:\/\/[^\s<>"']+/gi;
  var FILE_TYPES = {
    pdf: ["pdf", "PDF"], doc: ["doc", "DOC"], docx: ["doc", "DOC"], txt: ["doc", "TXT"], rtf: ["doc", "DOC"],
    xls: ["sheet", "XLS"], xlsx: ["sheet", "XLS"], csv: ["sheet", "CSV"], ppt: ["slide", "PPT"], pptx: ["slide", "PPT"],
    zip: ["zip", "ZIP"], rar: ["zip", "RAR"], "7z": ["zip", "7Z"], apk: ["zip", "APK"],
    mp4: ["video", "VIDEO"], mov: ["video", "VIDEO"], webm: ["video", "VIDEO"], mkv: ["video", "VIDEO"]
  };
  var FILE_LABEL = { pdf: "PDF ফাইল", doc: "ডকুমেন্ট", sheet: "স্প্রেডশিট", slide: "প্রেজেন্টেশন", zip: "ফাইল", video: "ভিডিও" };

  function urlInfo(u) {
    var path = u;
    try { path = new URL(u).pathname; } catch (e) {}
    var name = path.split("/").pop() || "";
    try { name = decodeURIComponent(name); } catch (e) {}
    var ext = (name.match(/\.([a-z0-9]{1,5})$/i) || [])[1];
    ext = ext ? ext.toLowerCase() : "";
    if (/^(jpe?g|png|gif|webp|avif|bmp)$/.test(ext)) return { kind: "image", name: name };
    if (/^(mp3|m4a|ogg|oga|wav|aac|opus)$/.test(ext)) return { kind: "audio", name: name };
    if (FILE_TYPES[ext]) return { kind: "file", type: FILE_TYPES[ext][0], badge: FILE_TYPES[ext][1], name: name };
    // Cloudinary "raw" uploads and similar keep no extension; treat them as a plain link.
    return { kind: "link", name: name };
  }

  function shortUrl(u) {
    var t = u.replace(/^https?:\/\/(www\.)?/i, "");
    return t.length > 42 ? t.slice(0, 40) + "…" : t;
  }

  /** Splits text into plain text and URLs (minus trailing punctuation such as ".", ")" or "।"). */
  function splitLinks(text) {
    var out = [];
    var last = 0;
    var m;
    URL_RE.lastIndex = 0;
    while ((m = URL_RE.exec(text))) {
      var url = m[0].replace(/[.,;:!?)\]}'"।]+$/, "");
      if (m.index > last) out.push({ text: text.slice(last, m.index) });
      out.push({ url: url });
      last = m.index + url.length;
      URL_RE.lastIndex = last;
    }
    if (last < text.length) out.push({ text: text.slice(last) });
    return out;
  }

  function renderFiles(files, side) {
    var box = el("div", "oc-files" + (side === "me" ? " me" : ""));
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var a = el("a", "oc-file");
      a.href = f.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.appendChild(el("span", "oc-file-ico " + f.type, f.badge));
      var t = el("span", "oc-file-text");
      var name = el("span", "oc-file-name", f.name || "ফাইল");
      name.title = f.name || "";
      t.appendChild(name);
      t.appendChild(el("span", "oc-file-sub", (FILE_LABEL[f.type] || "ফাইল") + " · খুলতে ট্যাপ করুন"));
      a.appendChild(t);
      box.appendChild(a);
    }
    list.insertBefore(box, typing);
  }

  function renderAudios(urls, side) {
    var box = el("div", "oc-audios" + (side === "me" ? " me" : ""));
    for (var i = 0; i < urls.length; i++) {
      var audio = el("audio");
      audio.controls = true;
      audio.preload = "none";
      audio.src = urls[i];
      box.appendChild(audio);
    }
    list.insertBefore(box, typing);
  }

  function renderPhotos(urls, side) {
    var good = [];
    for (var j = 0; j < urls.length; j++) if (isHttps(urls[j]) && good.indexOf(urls[j]) < 0) good.push(urls[j]);
    var row = el("div", "oc-photos" + (side === "me" ? " me" : "") + (good.length === 1 ? " one" : ""));
    urls = good;
    for (var i = 0; i < urls.length; i++) {
      var a = el("a");
      a.href = urls[i];
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      var img = el("img");
      img.src = urls[i];
      img.alt = "";
      img.loading = "lazy";
      img.onerror = (function (link) { return function () { if (link.parentNode) link.parentNode.removeChild(link); }; })(a);
      a.appendChild(img);
      row.appendChild(a);
    }
    if (row.childNodes.length) list.insertBefore(row, typing);
  }

  /** Message text with clickable links; image / file / voice URLs become previews below the bubble. */
  function renderMessage(msg, cls) {
    var side = cls === "me" ? "me" : "them";
    var photos = (msg.images || []).slice();
    var audios = [];
    var files = [];
    var content = String(msg.content || "");
    // Placeholder text stored for media-only replies.
    if (/^\[(Image|Voice message|Audio|File)\]$/i.test(content.trim()) && ((msg.images && msg.images.length) || (msg.audios && msg.audios.length))) content = "";
    for (var k = 0; msg.audios && k < msg.audios.length; k++) if (isHttps(msg.audios[k])) audios.push(msg.audios[k]);

    var bubble = el("div", "oc-msg " + cls);
    var hasText = false;
    var parts = splitLinks(content);
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (part.text != null) {
        bubble.appendChild(document.createTextNode(part.text));
        if (part.text.trim()) hasText = true;
        continue;
      }
      var info = urlInfo(part.url);
      if (info.kind === "image" && isHttps(part.url)) { photos.push(part.url); continue; }
      if (info.kind === "audio" && isHttps(part.url)) { audios.push(part.url); continue; }
      if (info.kind === "file") { files.push({ url: part.url, type: info.type, badge: info.badge, name: info.name }); continue; }
      var a = el("a", "oc-link", shortUrl(part.url));
      a.href = part.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.title = part.url;
      bubble.appendChild(a);
      hasText = true;
    }
    if (hasText) {
      // Drop whitespace left behind where a file/photo URL was lifted out of the text.
      bubble.normalize();
      if (bubble.lastChild && bubble.lastChild.nodeType === 3) bubble.lastChild.nodeValue = bubble.lastChild.nodeValue.replace(/\s+$/, "");
      if (bubble.firstChild && bubble.firstChild.nodeType === 3) bubble.firstChild.nodeValue = bubble.firstChild.nodeValue.replace(/^\s+/, "");
      list.insertBefore(bubble, typing);
    }
    if (photos.length) renderPhotos(photos, side);
    if (files.length) renderFiles(files, side);
    if (audios.length) renderAudios(audios, side);
  }

  function renderQuickReplies(options) {
    clearQuickReplies();
    quickRow = el("div", "oc-quick");
    for (var i = 0; i < options.length; i++) {
      (function (label) {
        var chip = el("button", "oc-chip", label);
        chip.type = "button";
        chip.addEventListener("click", function () { sendText(label); });
        quickRow.appendChild(chip);
      })(options[i]);
    }
    list.insertBefore(quickRow, typing);
  }

  function addMessage(msg) {
    if (msg.id && seen[msg.id]) return;
    if (msg.id) seen[msg.id] = true;
    var cls = msg.role === "CUSTOMER" ? "me" : msg.role === "AGENT" ? "agent" : msg.role === "NOTE" ? "note" : "bot";
    if (msg.role === "CUSTOMER") clearQuickReplies();
    renderMessage(msg, cls);
    if (msg.cards && msg.cards.length) renderCards(msg.cards);
    if (msg.quickReplies && msg.quickReplies.length) renderQuickReplies(msg.quickReplies);
    if (msg.createdAt && (!lastTimestamp || msg.createdAt > lastTimestamp)) lastTimestamp = msg.createdAt;
    if (!isOpen && msg.role !== "CUSTOMER" && msg.id !== "greeting") dot.style.display = "block";
    scrollToBottom();
  }

  list.appendChild(typing);
  addMessage({ id: "greeting", role: "AI", content: greeting });

  function fetchMessages() {
    var url = apiBase + "/api/widget/chat?key=" + encodeURIComponent(key) + "&visitorId=" + encodeURIComponent(visitorId);
    if (lastTimestamp) url += "&since=" + encodeURIComponent(lastTimestamp);
    return fetch(url, { method: "GET" })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (data && data.shop && !logoAttr) {
          var logo = isHttps(data.shop.logoUrl) ? data.shop.logoUrl : null;
          try { if (logo) window.localStorage.setItem(LOGO_KEY, logo); else window.localStorage.removeItem(LOGO_KEY); } catch (e) {}
          if (logo) setLogo(logo);
          else { avatar.classList.remove("show"); header.classList.remove("has-logo"); avatar.removeAttribute("data-src"); avatar.textContent = ""; }
        }
        if (!data || !data.messages) return;
        for (var i = 0; i < data.messages.length; i++) addMessage(data.messages[i]);
      })
      .catch(function () {});
  }

  function startPolling() {
    stopPolling();
    pollTimer = window.setInterval(function () { if (!sending) fetchMessages(); }, 4000);
  }
  function stopPolling() { if (pollTimer) { window.clearInterval(pollTimer); pollTimer = null; } }

  var TEASER_KEY = "aialap_teaser_seen_" + key;
  function hideTeaser() {
    teaser.classList.remove("show");
    try { window.sessionStorage.setItem(TEASER_KEY, "1"); } catch (e) {}
  }

  function setOpen(open) {
    isOpen = open;
    panel.classList.toggle("open", open);
    launch.classList.toggle("open", open);
    bubble.setAttribute("aria-label", open ? "চ্যাট বন্ধ করুন" : "চ্যাট খুলুন");
    bubble.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) {
      hideTeaser();
      dot.style.display = "none";
      fetchMessages();
      startPolling();
      setTimeout(function () { scrollToBottom(); input.focus(); }, 60);
    } else {
      stopPolling();
    }
  }

  bubble.addEventListener("click", function () { setOpen(!isOpen); });
  closeBtn.addEventListener("click", function () { setOpen(false); });
  teaser.addEventListener("click", function () { setOpen(true); });
  teaserClose.addEventListener("click", function (e) { e.stopPropagation(); hideTeaser(); });

  // Show the teaser once per browser session, a few seconds after load.
  var teaserSeen = false;
  try { teaserSeen = window.sessionStorage.getItem(TEASER_KEY) === "1"; } catch (e) {}
  if (!teaserSeen) setTimeout(function () { if (!isOpen) teaser.classList.add("show"); }, 4000);

  function autoGrow() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 110) + "px";
  }
  input.addEventListener("input", autoGrow);
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit", { cancelable: true })); }
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text || sending) return;
    input.value = "";
    autoGrow();
    sendText(text);
  });

  function errorText(status) {
    if (status === 429) return "অনেক দ্রুত মেসেজ পাঠানো হচ্ছে। একটু অপেক্ষা করে আবার চেষ্টা করুন।";
    if (status === 403 || status === 404) return "দুঃখিত, এই মুহূর্তে চ্যাট চালু নেই।";
    return "দুঃখিত, কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।";
  }

  function sendText(text) {
    text = String(text || "").trim().slice(0, 2000);
    if (!text || sending) return;
    sending = true;
    sendBtn.disabled = true;
    clearQuickReplies();
    var tempId = "tmp_" + Date.now();
    addMessage({ id: tempId, role: "CUSTOMER", content: text });
    typing.style.display = "flex";
    list.appendChild(typing);
    scrollToBottom();

    var pageProductId = (script.getAttribute("data-product-id") || window.OmniChatPageProductId || "").toString().trim().slice(0, 120);
    fetch(apiBase + "/api/widget/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspacePublicKey: key,
        visitorId: visitorId,
        message: text,
        pageUrl: window.location.href,
        pageTitle: (document.title || "").slice(0, 200),
        pageProductId: pageProductId || undefined
      })
    })
      .then(function (res) { return res.json().then(function (data) { return { ok: res.ok, status: res.status, data: data }; }); })
      .then(function (result) {
        var data = result.data || {};
        typing.style.display = "none";
        if (data.customerMessage && data.customerMessage.id) {
          seen[data.customerMessage.id] = true;
          if (data.customerMessage.createdAt > (lastTimestamp || "")) lastTimestamp = data.customerMessage.createdAt;
        }
        if (!result.ok) {
          addMessage({ role: "NOTE", content: errorText(result.status) });
        } else if (data.reply) {
          addMessage(data.reply);
        } else if (data.status === "PAUSED_HUMAN" || data.status === "NO_CREDITS" || data.status === "AI_DISABLED" || data.status === "OFF_HOURS" || data.status === "DAILY_LIMIT") {
          addMessage({ id: "note_wait_" + Date.now(), role: "NOTE", content: "ধন্যবাদ! আমাদের একজন প্রতিনিধি শীঘ্রই এখানে আপনাকে উত্তর দেবেন।" });
        } else if (data.status === "ERROR") {
          addMessage({ role: "NOTE", content: "দুঃখিত, এই মুহূর্তে উত্তর দেওয়া যাচ্ছে না। আমাদের একজন প্রতিনিধি শীঘ্রই যোগাযোগ করবেন।" });
        }
      })
      .catch(function () {
        typing.style.display = "none";
        addMessage({ role: "NOTE", content: "ইন্টারনেট সংযোগে সমস্যা। সংযোগ চেক করে আবার চেষ্টা করুন।" });
      })
      .then(function () {
        sending = false;
        sendBtn.disabled = false;
        typing.style.display = "none";
        input.focus();
      });
  }

  // Load previous conversation (and unread human replies) on page load.
  fetchMessages();
})();`;
