"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { liveEventsConnected, onLiveEvent, onLiveStateChange, type LiveEventName } from "@/lib/live-events";

/**
 * Re-renders the page's server components when one of `events` arrives over Pusher.
 * Several events in a burst (customer message + AI reply) give one refresh. A hidden tab
 * refreshes when it is shown again. While the socket is down, polls every `fallbackMs`.
 */
export function LiveRefresh({ events, fallbackMs = 10_000 }: { events: LiveEventName[]; fallbackMs?: number }) {
  const router = useRouter();
  const key = events.join(",");

  useEffect(() => {
    const wanted = new Set(key.split(","));
    let debounce: number | undefined;
    let dirty = false;
    let poll: number | undefined;

    const refresh = () => {
      if (document.visibilityState !== "visible") {
        dirty = true;
        return;
      }
      dirty = false;
      router.refresh();
    };
    const offEvent = onLiveEvent((name) => {
      if (!wanted.has(name)) return;
      window.clearTimeout(debounce);
      debounce = window.setTimeout(refresh, 400);
    });
    const onVisible = () => {
      if (document.visibilityState === "visible" && dirty) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);

    const setPolling = (live: boolean) => {
      window.clearInterval(poll);
      poll = live ? undefined : window.setInterval(refresh, fallbackMs);
    };
    setPolling(liveEventsConnected());
    const offState = onLiveStateChange((live) => {
      setPolling(live);
      if (live) refresh(); // catch up on anything missed while the socket was down
    });

    return () => {
      offEvent();
      offState();
      document.removeEventListener("visibilitychange", onVisible);
      window.clearTimeout(debounce);
      window.clearInterval(poll);
    };
  }, [key, fallbackMs, router]);

  return null;
}
