"use client";

import { useEffect } from "react";

const KEY = "oc_session_refreshed_at";
/** Ask at most this often; the server renews the cookie at most every 12 hours. */
const EVERY_MS = 6 * 60 * 60_000;

/** Keeps a signed-in person signed in while they use the app: renews the session now and then. */
export function SessionKeepAlive() {
  useEffect(() => {
    function maybeRefresh() {
      if (document.visibilityState !== "visible") return;
      let last = 0;
      try {
        last = Number(localStorage.getItem(KEY)) || 0;
      } catch {
        // storage blocked: just ask
      }
      if (Date.now() - last < EVERY_MS) return;
      void fetch("/api/auth/refresh", { method: "POST", cache: "no-store" })
        .then((res) => {
          if (res.ok) localStorage.setItem(KEY, String(Date.now()));
        })
        .catch(() => undefined);
    }
    maybeRefresh();
    const timer = window.setInterval(maybeRefresh, 30 * 60_000);
    document.addEventListener("visibilitychange", maybeRefresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", maybeRefresh);
    };
  }, []);
  return null;
}
