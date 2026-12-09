import type { MetaManagedPage } from "@/lib/meta";
import { randomToken } from "@/lib/tokens";

interface PendingMetaSelection {
  userId: string;
  workspaceId: string;
  pages: MetaManagedPage[];
  expiresAt: number;
}

const TTL_MS = 10 * 60 * 1000; // 10 minutes
const globalForMeta = globalThis as unknown as { __pendingMetaPages?: Map<string, PendingMetaSelection> };
const store = globalForMeta.__pendingMetaPages ?? new Map<string, PendingMetaSelection>();
if (process.env.NODE_ENV !== "production") globalForMeta.__pendingMetaPages = store;

function pruneExpired() {
  const now = Date.now();
  for (const [k, v] of store) {
    if (v.expiresAt <= now) store.delete(k);
  }
}

export function savePendingMetaPages(userId: string, workspaceId: string, pages: MetaManagedPage[]): string {
  pruneExpired();
  const token = randomToken(18);
  store.set(token, { userId, workspaceId, pages, expiresAt: Date.now() + TTL_MS });
  return token;
}

export function getPendingMetaPages(token: string, userId: string, workspaceId: string): MetaManagedPage[] | null {
  pruneExpired();
  const entry = store.get(token);
  if (!entry) return null;
  if (entry.userId !== userId || entry.workspaceId !== workspaceId) return null;
  return entry.pages;
}

export function clearPendingMetaPages(token: string): void {
  store.delete(token);
}
