"use client";

/**
 * In-page bus between HumanAlertWatcher (owns the Pusher subscription) and pages that want to
 * re-render on a live event (LiveRefresh). Also tells them whether the socket is up, so they can
 * poll instead while it is not.
 */
export type LiveEventName = "inbox-changed" | "comments-changed";

const EVENT = "oc-live";
const STATE = "oc-live-state";
let connected = false;

export function emitLiveEvent(name: LiveEventName, payload: Record<string, unknown>): void {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { name, payload } }));
}

export function onLiveEvent(handler: (name: LiveEventName, payload: Record<string, unknown>) => void): () => void {
  const fn = (e: Event) => {
    const d = (e as CustomEvent<{ name: LiveEventName; payload: Record<string, unknown> }>).detail;
    if (d) handler(d.name, d.payload);
  };
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

export function setLiveEventsConnected(live: boolean): void {
  if (connected === live) return;
  connected = live;
  window.dispatchEvent(new CustomEvent(STATE, { detail: live }));
}

export function liveEventsConnected(): boolean {
  return connected;
}

export function onLiveStateChange(handler: (live: boolean) => void): () => void {
  const fn = (e: Event) => handler(Boolean((e as CustomEvent<boolean>).detail));
  window.addEventListener(STATE, fn);
  return () => window.removeEventListener(STATE, fn);
}
