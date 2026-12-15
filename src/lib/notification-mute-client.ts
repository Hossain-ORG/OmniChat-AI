"use client";

import { isNotificationMuted, type NotificationType } from "@/lib/notification-prefs";

/**
 * The workspace's silenced notification types, kept in sync by HumanAlertWatcher (it re-reads them
 * from /api/notifications/human on every navigation). Silenced types still toast, but make no sound
 * and raise no system notification.
 */
let muted: string[] = [];

export function setMutedNotifications(next: string[] | undefined): void {
  if (next) muted = next;
}

export function isMutedOnClient(type: NotificationType): boolean {
  return isNotificationMuted(muted, type);
}
