import Pusher from "pusher";
import { env } from "@/lib/env";
import { workspaceChannel } from "@/lib/realtime-channels";

let pusherClient: Pusher | null = null;
/** Server-side Pusher client, or null when Pusher is not configured. */
export function getPusher(): Pusher | null {
  if (!env.pusherEnabled) return null;
  if (!pusherClient) {
    pusherClient = new Pusher({
      appId: env.pusherAppId!,
      key: env.pusherKey!,
      secret: env.pusherSecret!,
      cluster: env.pusherCluster!,
      useTLS: true,
    });
  }
  return pusherClient;
}

export async function triggerPusher(channel: string, event: string, data: Record<string, unknown>): Promise<void> {
  const pusher = getPusher();
  if (!pusher) return;
  try {
    await pusher.trigger(channel, event, data);
  } catch (err) {
    console.error(`[pusher] ${event} trigger failed:`, err);
  }
}

/**
 * Live-update events for open pages: the inbox and comments lists re-render when these arrive
 * (LiveRefresh). Sent from the Prisma client on every message / comment write, so no write path
 * can forget them. Fire-and-forget: a lost event only means the page waits for the next one.
 */
export function emitInboxChanged(workspaceId: string, conversationId: string): void {
  void triggerPusher(workspaceChannel(workspaceId), "inbox-changed", { conversationId });
}

export function emitCommentsChanged(workspaceId: string): void {
  void triggerPusher(workspaceChannel(workspaceId), "comments-changed", {});
}
