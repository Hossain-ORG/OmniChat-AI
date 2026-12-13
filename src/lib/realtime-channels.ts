/**
 * Pusher channel names shared by server (trigger) and browser (subscribe).
 * Every channel is `private-`: the browser must be authorized by /api/pusher/auth
 * before Pusher lets it subscribe, so nobody can listen in with only the public key.
 */
export const ADMIN_ALERTS_CHANNEL = "private-admin-alerts";
export const ANNOUNCEMENTS_CHANNEL = "private-platform-announcements";

const WORKSPACE_PREFIX = "private-workspace-";

export function workspaceChannel(workspaceId: string): string {
  return `${WORKSPACE_PREFIX}${workspaceId}`;
}

export type ChannelAccessRule =
  | { kind: "workspace"; workspaceId: string }
  | { kind: "admin" }
  | { kind: "announcements" }
  | { kind: "unknown" };

/** Decode a channel name into the access rule /api/pusher/auth must enforce. */
export function parseChannel(channelName: string): ChannelAccessRule {
  if (channelName === ADMIN_ALERTS_CHANNEL) return { kind: "admin" };
  if (channelName === ANNOUNCEMENTS_CHANNEL) return { kind: "announcements" };
  if (channelName.startsWith(WORKSPACE_PREFIX)) {
    const workspaceId = channelName.slice(WORKSPACE_PREFIX.length);
    if (/^[A-Za-z0-9_-]{1,64}$/.test(workspaceId)) return { kind: "workspace", workspaceId };
  }
  return { kind: "unknown" };
}
