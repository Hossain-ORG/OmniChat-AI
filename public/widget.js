(function () {
  if (typeof window === "undefined" || window.__OMNICHAT_WIDGET_LOADED__) return;
  window.__OMNICHAT_WIDGET_LOADED__ = true;

  var script = document.currentScript;
  if (!script) {
    var scripts = document.querySelectorAll("script[data-key]");
    script = scripts[scripts.length - 1];
  }
  if (!script) return;

  var publicKey = script.getAttribute("data-key");
  if (!publicKey) return;

  var scriptUrl = new URL(script.src, window.location.href);
  var apiBase = scriptUrl.origin;
  var titleText = script.getAttribute("data-title") || "Chat with us";
  var greetingText =
    script.getAttribute("data-greeting") ||
    "Hello! Ask us anything about our products, prices, or services.";
  var accentColor = script.getAttribute("data-color") || "#6366f1";

  var storageKey = "omnichat_visitor_" + publicKey;
  var visitorId = null;
  try {
    visitorId = localStorage.getItem(storageKey);
    if (!visitorId) {
      visitorId =
        "web_" +
        (typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
          : Math.random().toString(36).slice(2) + Date.now().toString(36));
      localStorage.setItem(storageKey, visitorId);
    }
  } catch (e) {
    visitorId = "web_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  var host = document.createElement("div");
  host.id = "omnichat-widget-root";
  host.style.position = "fixed";
  host.style.bottom = "20px";
  host.style.right = "20px";
  host.style.zIndex = "2147483000";
  document.body.appendChild(host);

  var shadow = host.attachShadow({ mode: "open" });

  var style = document.createElement("style");
  style.textContent = [
    "* { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }",
    ".oc-btn { width: 56px; height: 56px; border-radius: 9999px; border: none; cursor: pointer; background: linear-gradient(135deg, #1a7bff, " + accentColor + "); color: #fff; box-shadow: 0 10px 28px rgba(0,0,0,0.28); display: flex; align-items: center; justify-content: center; transition: transform .18s ease, box-shadow .18s ease; margin-left: auto; }",
    ".oc-btn:hover { transform: scale(1.06); box-shadow: 0 14px 32px rgba(0,0,0,0.36); }",
    ".oc-panel { width: 360px; max-width: calc(100vw - 24px); height: 500px; max-height: calc(100vh - 96px); margin-bottom: 14px; border-radius: 16px; overflow: hidden; background: #0f121b; color: #f1f5f9; border: 1px solid rgba(255,255,255,0.12); box-shadow: 0 20px 50px rgba(0,0,0,0.45); display: none; flex-direction: column; }",
    ".oc-panel.open { display: flex; }",
    ".oc-head { padding: 14px 16px; background: linear-gradient(135deg, #1a7bff, " + accentColor + "); color: #fff; display: flex; align-items: center; justify-content: space-between; gap: 10px; }",
    ".oc-title { font-size: 14px; font-weight: 600; margin: 0; }",
    ".oc-sub { font-size: 11px; opacity: 0.88; margin: 2px 0 0; }",
    ".oc-close { background: rgba(255,255,255,0.18); border: none; color: #fff; width: 28px; height: 28px; border-radius: 8px; cursor: pointer; font-size: 16px; line-height: 1; display: flex; align-items: center; justify-content: center; }",
    ".oc-close:hover { background: rgba(255,255,255,0.28); }",
    ".oc-msgs { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; }",
    ".oc-msg { max-width: 82%; padding: 9px 12px; border-radius: 14px; font-size: 13px; line-height: 1.45; white-space: pre-wrap; word-break: break-word; }",
    ".oc-msg.ai { align-self: flex-start; background: #1c2131; color: #e2e8f0; border-bottom-left-radius: 4px; }",
    ".oc-msg.user { align-self: flex-end; background: linear-gradient(135deg, #1a7bff, " + accentColor + "); color: #fff; border-bottom-right-radius: 4px; }",
    ".oc-form { display: flex; gap: 8px; padding: 10px 12px; border-top: 1px solid rgba(255,255,255,0.08); background: #0b0d14; }",
    ".oc-input { flex: 1; background: #161a26; color: #fff; border: 1px solid rgba(255,255,255,0.12); border-radius: 10px; padding: 9px 12px; font-size: 13px; outline: none; }",
    ".oc-input:focus { border-color: #6366f1; }",
    ".oc-send { background: linear-gradient(135deg, #1a7bff, " + accentColor + "); color: #fff; border: none; border-radius: 10px; padding: 0 14px; font-size: 13px; font-weight: 600; cursor: pointer; }",
    ".oc-send:disabled { opacity: 0.55; cursor: not-allowed; }",
    ".oc-typing { align-self: flex-start; font-size: 12px; color: #94a3b8; padding: 4px 8px; }",
  ].join("\n");
  shadow.appendChild(style);

  var panel = document.createElement("div");
  panel.className = "oc-panel";
  panel.innerHTML =
    '<div class="oc-head">' +
    '  <div><p class="oc-title"></p><p class="oc-sub">Online</p></div>' +
    '  <button type="button" class="oc-close" aria-label="Close">&times;</button>' +
    "</div>" +
    '<div class="oc-msgs"></div>' +
    '<form class="oc-form">' +
    '  <input type="text" class="oc-input" placeholder="Write a message..." autocomplete="off" />' +
    '  <button type="submit" class="oc-send">Send</button>' +
    "</form>";
  shadow.appendChild(panel);

  var titleEl = panel.querySelector(".oc-title");
  titleEl.textContent = titleText;

  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "oc-btn";
  btn.setAttribute("aria-label", titleText);
  btn.innerHTML =
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>';
  shadow.appendChild(btn);

  var msgsEl = panel.querySelector(".oc-msgs");
  var formEl = panel.querySelector(".oc-form");
  var inputEl = panel.querySelector(".oc-input");
  var sendBtn = panel.querySelector(".oc-send");
  var closeBtn = panel.querySelector(".oc-close");

  var isOpen = false;
  var loadedHistory = false;
  var lastTimestamp = null;
  var seenIds = {};
  var pollTimer = null;

  function appendMessage(id, role, content, createdAt) {
    if (id && seenIds[id]) return;
    if (id) seenIds[id] = true;
    if (createdAt) lastTimestamp = createdAt;
    var div = document.createElement("div");
    div.className = "oc-msg " + (role === "CUSTOMER" ? "user" : "ai");
    div.textContent = content;
    msgsEl.appendChild(div);
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  function loadHistory(since) {
    var url =
      apiBase +
      "/api/widget/chat?key=" +
      encodeURIComponent(publicKey) +
      "&visitorId=" +
      encodeURIComponent(visitorId) +
      (since ? "&since=" + encodeURIComponent(since) : "&limit=30");

    fetch(url)
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (data) {
        if (!data || !Array.isArray(data.messages)) return;
        if (!loadedHistory && data.messages.length === 0) {
          appendMessage("greeting", "AI", greetingText, null);
        }
        for (var i = 0; i < data.messages.length; i++) {
          var m = data.messages[i];
          appendMessage(m.id, m.role, m.content, m.createdAt);
        }
        loadedHistory = true;
      })
      .catch(function () {});
  }

  function startPolling() {
    if (pollTimer) return;
    pollTimer = setInterval(function () {
      if (isOpen && lastTimestamp) {
        loadHistory(lastTimestamp);
      }
    }, 5000);
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function toggle(next) {
    isOpen = typeof next === "boolean" ? next : !isOpen;
    if (isOpen) {
      panel.classList.add("open");
      if (!loadedHistory) loadHistory(null);
      startPolling();
      setTimeout(function () {
        inputEl.focus();
      }, 50);
    } else {
      panel.classList.remove("open");
      stopPolling();
    }
  }

  btn.addEventListener("click", function () {
    toggle();
  });
  closeBtn.addEventListener("click", function () {
    toggle(false);
  });

  formEl.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = inputEl.value.trim();
    if (!text) return;

    inputEl.value = "";
    sendBtn.disabled = true;

    var tempId = "local_" + Date.now();
    appendMessage(tempId, "CUSTOMER", text, null);

    var typingEl = document.createElement("div");
    typingEl.className = "oc-typing";
    typingEl.textContent = "Typing...";
    msgsEl.appendChild(typingEl);
    msgsEl.scrollTop = msgsEl.scrollHeight;

    fetch(apiBase + "/api/widget/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspacePublicKey: publicKey,
        visitorId: visitorId,
        message: text,
      }),
    })
      .then(function (r) {
        return r.json();
      })
      .then(function (data) {
        if (typingEl.parentNode) typingEl.parentNode.removeChild(typingEl);
        if (data && data.customerMessage && data.customerMessage.id) {
          seenIds[data.customerMessage.id] = true;
          lastTimestamp = data.customerMessage.createdAt;
        }
        if (data && data.reply) {
          appendMessage(data.reply.id, "AI", data.reply.content, data.reply.createdAt);
        } else if (data && data.error) {
          appendMessage(null, "AI", data.error, null);
        }
      })
      .catch(function () {
        if (typingEl.parentNode) typingEl.parentNode.removeChild(typingEl);
        appendMessage(null, "AI", "Could not send message. Please try again.", null);
      })
      .finally(function () {
        sendBtn.disabled = false;
        inputEl.focus();
      });
  });
})();
