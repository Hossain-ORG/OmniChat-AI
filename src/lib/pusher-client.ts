"use client";

import Pusher, { type Channel } from "pusher-js";

export interface PusherConfig {
  key: string;
  cluster: string;
}

/**
 * One shared browser connection for every component (bell, support widget, admin watcher).
 * Channels are private, so pusher-js asks /api/pusher/auth to sign each subscription.
 */
let shared: { pusher: Pusher; key: string; cluster: string; users: number } | null = null;
const channelRefs = new Map<string, number>();

function acquire(cfg: PusherConfig): Pusher {
  if (shared && (shared.key !== cfg.key || shared.cluster !== cfg.cluster)) {
    shared.pusher.disconnect();
    shared = null;
    channelRefs.clear();
  }
  if (!shared) {
    shared = {
      pusher: new Pusher(cfg.key, {
        cluster: cfg.cluster,
        channelAuthorization: { endpoint: "/api/pusher/auth", transport: "ajax" },
      }),
      key: cfg.key,
      cluster: cfg.cluster,
      users: 0,
    };
  }
  shared.users += 1;
  return shared.pusher;
}

function release(pusher: Pusher): void {
  if (!shared || shared.pusher !== pusher) return;
  shared.users -= 1;
  if (shared.users <= 0) {
    shared.pusher.disconnect();
    shared = null;
    channelRefs.clear();
  }
}

export type EventHandlers = Record<string, (payload: never) => void>;

/**
 * Subscribe to `channelName` and bind `handlers`. Returns a cleanup that unbinds only these
 * handlers and unsubscribes when no other component still listens on the channel.
 */
export function subscribeChannel(cfg: PusherConfig, channelName: string, handlers: EventHandlers): () => void {
  const pusher = acquire(cfg);
  const channel: Channel = pusher.channel(channelName) ?? pusher.subscribe(channelName);
  channelRefs.set(channelName, (channelRefs.get(channelName) ?? 0) + 1);

  const bound = Object.entries(handlers).map(([event, fn]) => {
    const cb = fn as (payload: unknown) => void;
    channel.bind(event, cb);
    return [event, cb] as const;
  });

  return () => {
    for (const [event, cb] of bound) channel.unbind(event, cb);
    const left = (channelRefs.get(channelName) ?? 1) - 1;
    if (left <= 0) {
      channelRefs.delete(channelName);
      pusher.unsubscribe(channelName);
    } else {
      channelRefs.set(channelName, left);
    }
    release(pusher);
  };
}

const DOWN_STATES = new Set(["unavailable", "failed", "disconnected"]);

/**
 * Report whether the realtime link is usable. `onChange(false)` fires when the socket is
 * unavailable/failed/disconnected, so callers can fall back to polling. (A refused private-channel
 * subscription is reported per channel as the `pusher:subscription_error` event instead.)
 */
export function watchConnection(cfg: PusherConfig, onChange: (live: boolean) => void): () => void {
  const pusher = acquire(cfg);
  const handler = ({ current }: { current: string }) => onChange(!DOWN_STATES.has(current));
  pusher.connection.bind("state_change", handler);
  onChange(!DOWN_STATES.has(pusher.connection.state));
  return () => {
    pusher.connection.unbind("state_change", handler);
    release(pusher);
  };
}
