"use client";

import { isNotificationMuted, type NotificationType } from "@/lib/notification-prefs";
import type { ModuleKey } from "@/lib/permissions";

/**
 * The member's silenced notification types and allowed modules, kept in sync by HumanAlertWatcher
 * (it re-reads them from /api/notifications/human on every navigation). Silenced types still toast,
 * but make no sound and raise no system notification. Events for modules the member can't open are
 * ignored altogether.
 */
let muted: string[] = [];
/** null until the first sync: treat as "allowed" so owners never miss an early event. */
let modules: string[] | null = null;

export function setMutedNotifications(next: string[] | undefined): void {
  if (next) muted = next;
}

export function setAllowedModules(next: string[] | undefined): void {
  if (next) modules = next;
}

export function isMutedOnClient(type: NotificationType): boolean {
  return isNotificationMuted(muted, type);
}

let role: string | null = null;
let userId: string | null = null;

export function setClientUserId(next: string | undefined): void {
  if (next) userId = next;
}

export function clientUserId(): string | null {
  return userId;
}

export function setClientRole(next: string | undefined): void {
  if (next) role = next;
}

export function clientIsOwner(): boolean {
  return role === "OWNER";
}

export function clientHasModule(key: ModuleKey): boolean {
  return modules === null || modules.includes(key);
}
