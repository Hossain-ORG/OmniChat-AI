/**
 * Vanilla JS chat widget served at /widget.js. Embed with:
 *   <script src="https://YOUR_APP/widget.js" data-key="pk_xxx" async></script>
 * Optional attributes: data-title, data-greeting, data-color (#hex), data-position (left|right), data-api.
 *
 * The widget renders inside a Shadow DOM (no CSS conflicts with the host page), keeps a
 * per-browser visitor id in localStorage, and polls for human-agent replies while open.
 * All message text is rendered with textContent (no HTML injection).
 */
export const WIDGET_SCRIPT = String.raw`(function () {
  "use strict";
  if (window.__omnichatWidgetLoaded) return;
  window.__omnichatWidgetLoaded = true;

  var script = document.currentScript || document.querySelector('script[src*="widget.js"][data-key]');
  if (!script) return;
  var key = script.getAttribute("data-key");
  if (!key) { console.warn("[OmniChat] Missing data-key attribute on widget script."); return; }

  var apiBase = (script.getAttribute("data-api") || new URL(script.src, window.location.href).origin).replace(/\/+$/, "");
  var colorAttr = script.getAttribute("data-color") || "";
  var color = /^#[0-9a-fA-F]{3,8}$/.test(colorAttr) ? colorAttr : "#4f46e5";
  var title = script.getAttribute("data-title") || "Chat with us";
  var greeting = script.getAttribute("data-greeting") || "Hi! 👋 How can we help you today?";
  var position = script.getAttribute("data-position") === "left" ? "left" : "right";

  var storageKey = "omnichat_visitor_" + key;
  var visitorId = null;
  try { visitorId = window.localStorage.getItem(storageKey); } catch (e) {}
  if (!visitorId) {
    visitorId = "v_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    try { window.localStorage.setItem(storageKey, visitorId); } catch (e) {}
  }

  var css = [
    ":host { all: initial; }",
    "* { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans Bengali', sans-serif; }",
    ".oc-bubble { position: fixed; bottom: 20px; " + position + ": 20px; width: 58px; height: 58px; border-radius: 50%; background: var(--oc-color); color: #fff; border: none; cursor: pointer; box-shadow: 0 8px 24px rgba(0,0,0,.2); display: flex; align-items: center; justify-content: center; z-index: 2147483000; transition: transform .2s; }",
    ".oc-bubble:hover { transform: scale(1.06); }",
    ".oc-bubble svg { width: 28px; height: 28px; }",
    ".oc-dot { position: absolute; top: 4px; right: 4px; width: 12px; height: 12px; border-radius: 50%; background: #ef4444; border: 2px solid #fff; display: none; }",
    ".oc-panel { position: fixed; bottom: 90px; " + position + ": 20px; width: 360px; max-width: calc(100vw - 32px); height: 520px; max-height: calc(100vh - 120px); background: #fff; border-radius: 16px; box-shadow: 0 16px 48px rgba(0,0,0,.22); display: none; flex-direction: column; overflow: hidden; z-index: 2147483000; }",
    ".oc-panel.open { display: flex; }",
    ".oc-header { background: var(--oc-color); color: #fff; padding: 14px 16px; display: flex; align-items: center; justify-content: space-between; }",
    ".oc-header strong { font-size: 15px; }",
    ".oc-header small { display: block; font-size: 12px; opacity: .85; margin-top: 2px; }",
    ".oc-close { background: transparent; border: none; color: #fff; font-size: 22px; cursor: pointer; line-height: 1; }",
    ".oc-messages { flex: 1; overflow-y: auto; padding: 14px; background: #f8fafc; display: flex; flex-direction: column; gap: 8px; }",
    ".oc-msg { max-width: 82%; padding: 9px 12px; border-radius: 14px; font-size: 14px; line-height: 1.45; white-space: pre-wrap; word-wrap: break-word; }",
    ".oc-msg.bot { background: #fff; color: #0f172a; border: 1px solid #e2e8f0; align-self: flex-start; border-bottom-left-radius: 4px; }",
    ".oc-msg.agent { background: #ecfdf5; color: #064e3b; border: 1px solid #a7f3d0; align-self: flex-start; border-bottom-left-radius: 4px; }",
    ".oc-msg.me { background: var(--oc-color); color: #fff; align-self: flex-end; border-bottom-right-radius: 4px; }",
    ".oc-msg.note { align-self: center; background: transparent; color: #64748b; font-size: 12px; text-align: center; }",
    ".oc-typing { align-self: flex-start; color: #64748b; font-size: 13px; padding: 4px 6px; display: none; }",
    ".oc-form { display: flex; gap: 8px; padding: 10px; border-top: 1px solid #e2e8f0; background: #fff; }",
    ".oc-input { flex: 1; border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 12px; font-size: 14px; outline: none; resize: none; max-height: 96px; }",
    ".oc-input:focus { border-color: var(--oc-color); }",
    ".oc-send { background: var(--oc-color); color: #fff; border: none; border-radius: 10px; padding: 0 14px; font-size: 14px; font-weight: 600; cursor: pointer; }",
    ".oc-send:disabled { opacity: .5; cursor: not-allowed; }",
    ".oc-brand { text-align: center; font-size: 11px; color: #94a3b8; padding: 0 0 8px; background: #fff; }",
    ".oc-cards { align-self: stretch; display: flex; gap: 8px; overflow-x: auto; padding: 2px 2px 6px; scroll-snap-type: x mandatory; }",
    ".oc-card { flex: 0 0 168px; scroll-snap-align: start; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; display: flex; flex-direction: column; }",
    ".oc-card img { width: 100%; height: 120px; object-fit: cover; background: #f1f5f9; display: block; }",
    ".oc-card-body { padding: 8px 10px; display: flex; flex-direction: column; gap: 3px; flex: 1; }",
    ".oc-card-title { font-size: 13px; font-weight: 600; color: #0f172a; line-height: 1.3; }",
    ".oc-card-meta { font-size: 12px; color: #475569; }",
    ".oc-card-out { font-size: 11px; color: #b91c1c; }",
    ".oc-card-btn { margin: 0 10px 10px; border: 1px solid var(--oc-color); color: var(--oc-color); background: #fff; border-radius: 8px; padding: 6px; font-size: 12px; font-weight: 600; cursor: pointer; }",
    ".oc-card-btn:disabled { opacity: .5; cursor: not-allowed; }",
    ".oc-photos { align-self: flex-start; display: flex; flex-wrap: wrap; gap: 6px; max-width: 82%; }",
    ".oc-photos a { display: block; }",
    ".oc-photos img { width: 96px; height: 96px; object-fit: cover; border-radius: 10px; border: 1px solid #e2e8f0; display: block; }",
    ".oc-quick { align-self: flex-end; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; max-width: 90%; }",
    ".oc-chip { border: 1px solid var(--oc-color); color: var(--oc-color); background: #fff; border-radius: 999px; padding: 5px 11px; font-size: 13px; cursor: pointer; }"
  ].join("\n");

  var host = document.createElement("div");
  host.id = "omnichat-widget";
  host.style.setProperty("--oc-color", color);
  document.body.appendChild(host);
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

  var bubble = el("button", "oc-bubble");
  bubble.setAttribute("aria-label", "Open chat");
  bubble.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  var dot = el("span", "oc-dot");
  bubble.appendChild(dot);

  var panel = el("div", "oc-panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", title);
  var header = el("div", "oc-header");
  var headerText = el("div");
  headerText.appendChild(el("strong", null, title));
  headerText.appendChild(el("small", null, "We usually reply instantly"));
  var closeBtn = el("button", "oc-close", "×");
  closeBtn.setAttribute("aria-label", "Close chat");
  header.appendChild(headerText);
  header.appendChild(closeBtn);

  var list = el("div", "oc-messages");
  var typing = el("div", "oc-typing", "Typing…");
  var form = el("form", "oc-form");
  var input = el("textarea", "oc-input");
  input.setAttribute("rows", "1");
  input.setAttribute("placeholder", "Type a message…");
  input.setAttribute("maxlength", "2000");
  var sendBtn = el("button", "oc-send", "Send");
  sendBtn.setAttribute("type", "submit");
  form.appendChild(input);
  form.appendChild(sendBtn);

  panel.appendChild(header);
  panel.appendChild(list);
  panel.appendChild(form);
  panel.appendChild(el("div", "oc-brand", "Powered by OmniChat AI"));
  root.appendChild(bubble);
  root.appendChild(panel);

  var seen = {};
  var lastTimestamp = null;
  var isOpen = false;
  var sending = false;
  var pollTimer = null;

  function scrollToBottom() { list.scrollTop = list.scrollHeight; }

  var quickRow = null;
  function clearQuickReplies() {
    if (quickRow && quickRow.parentNode) quickRow.parentNode.removeChild(quickRow);
    quickRow = null;
  }
  function isHttps(u) { return typeof u === "string" && /^https:\/\//i.test(u); }

  function renderCards(cards) {
    var row = el("div", "oc-cards");
    for (var i = 0; i < cards.length; i++) {
      (function (c) {
        var card = el("div", "oc-card");
        if (isHttps(c.imageUrl)) {
          var img = el("img");
          img.src = c.imageUrl;
          img.alt = c.title || "";
          img.loading = "lazy";
          card.appendChild(img);
        }
        var body = el("div", "oc-card-body");
        body.appendChild(el("div", "oc-card-title", c.title));
        var meta = [c.priceText, c.duration].filter(Boolean).join(" · ");
        if (meta) body.appendChild(el("div", "oc-card-meta", meta));
        if (c.kind !== "SERVICE" && c.inStock === false) body.appendChild(el("div", "oc-card-out", "Out of stock"));
        card.appendChild(body);
        var isService = c.kind === "SERVICE";
        var btn = el("button", "oc-card-btn", isService ? "বুক করতে চাই" : "এটি নিতে চাই");
        btn.type = "button";
        if (!isService && c.inStock === false) btn.disabled = true;
        btn.addEventListener("click", function () {
          sendText((isService ? "আমি এই সার্ভিসটি বুক করতে চাই: " : "আমি এটি নিতে চাই: ") + c.title);
        });
        card.appendChild(btn);
        row.appendChild(card);
      })(cards[i]);
    }
    list.insertBefore(row, typing);
  }

  function renderPhotos(urls) {
    var row = el("div", "oc-photos");
    for (var i = 0; i < urls.length; i++) {
      if (!isHttps(urls[i])) continue;
      var a = el("a");
      a.href = urls[i];
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      var img = el("img");
      img.src = urls[i];
      img.alt = "";
      img.loading = "lazy";
      a.appendChild(img);
      row.appendChild(a);
    }
    if (row.childNodes.length) list.insertBefore(row, typing);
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
    list.insertBefore(el("div", "oc-msg " + cls, msg.content), typing);
    if (msg.images && msg.images.length) renderPhotos(msg.images);
    if (msg.cards && msg.cards.length) renderCards(msg.cards);
    if (msg.quickReplies && msg.quickReplies.length) renderQuickReplies(msg.quickReplies);
    if (msg.createdAt && (!lastTimestamp || msg.createdAt > lastTimestamp)) lastTimestamp = msg.createdAt;
    if (!isOpen && msg.role !== "CUSTOMER") dot.style.display = "block";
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

  function setOpen(open) {
    isOpen = open;
    panel.classList.toggle("open", open);
    if (open) {
      dot.style.display = "none";
      fetchMessages();
      startPolling();
      setTimeout(function () { input.focus(); }, 50);
    } else {
      stopPolling();
    }
  }

  bubble.addEventListener("click", function () { setOpen(!isOpen); });
  closeBtn.addEventListener("click", function () { setOpen(false); });

  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit", { cancelable: true })); }
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text || sending) return;
    input.value = "";
    sendText(text);
  });

  function sendText(text) {
    text = String(text || "").trim().slice(0, 2000);
    if (!text || sending) return;
    sending = true;
    sendBtn.disabled = true;
    clearQuickReplies();
    var tempId = "tmp_" + Date.now();
    addMessage({ id: tempId, role: "CUSTOMER", content: text });
    typing.style.display = "block";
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
      .then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); })
      .then(function (result) {
        var data = result.data || {};
        if (data.customerMessage && data.customerMessage.id) {
          seen[data.customerMessage.id] = true;
          if (data.customerMessage.createdAt > (lastTimestamp || "")) lastTimestamp = data.customerMessage.createdAt;
        }
        if (!result.ok) {
          addMessage({ role: "NOTE", content: data.error || "Sorry, something went wrong. Please try again." });
        } else if (data.reply) {
          addMessage(data.reply);
        } else if (data.status === "PAUSED_HUMAN" || data.status === "NO_CREDITS" || data.status === "AI_DISABLED") {
          addMessage({ id: "note_wait_" + Date.now(), role: "NOTE", content: "Thanks! A team member will reply to you here shortly." });
        } else if (data.status === "ERROR") {
          addMessage({ role: "NOTE", content: "Sorry, we could not reply right now. A team member will get back to you." });
        }
      })
      .catch(function () {
        addMessage({ role: "NOTE", content: "Network error. Please check your connection and try again." });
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
