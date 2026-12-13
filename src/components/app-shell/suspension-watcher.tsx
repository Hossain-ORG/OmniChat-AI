"use client";

import { useEffect } from "react";
import { sessionStatusAction } from "@/server/actions/auth";

const CHECK_EVERY_MS = 60_000;

/** Signs the user out (with the explanation on the login page) soon after an admin suspends their workspace. */
export function SuspensionWatcher() {
  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      try {
        const { suspended } = await sessionStatusAction();
        if (suspended && !stopped) window.location.assign("/auth/suspended");
      } catch {
        // Offline or a deploy in progress: try again on the next tick.
      }
    };
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, []);
  return null;
}
