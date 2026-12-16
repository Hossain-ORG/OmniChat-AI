import { isWorkspaceLive } from "@/lib/account-lifecycle";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";

const KEY_PREFIX = "oc_live_";

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

export function generateWorkspaceApiKey(): { rawKey: string; keyPrefix: string; keyHash: string } {
  const token = crypto.randomBytes(24).toString("hex");
  const rawKey = `${KEY_PREFIX}${token}`;
  return {
    rawKey,
    keyPrefix: rawKey.slice(0, 16),
    keyHash: hashApiKey(rawKey),
  };
}

export async function authenticateWorkspaceApiKey(authHeader: string | null) {
  if (!authHeader) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
  if (!match) return null;
  const rawKey = match[1];
  if (!rawKey.startsWith(KEY_PREFIX) || rawKey.length < 24) return null;

  const keyHash = hashApiKey(rawKey);
  const record = await prisma.workspaceApiKey.findUnique({
    where: { keyHash },
    include: {
      workspace: {
        select: { id: true, name: true, status: true, businessType: true, currency: true, deletionRequestedAt: true, deletedAt: true },
      },
    },
  });
  if (!record || record.revokedAt) return null;
  if (!isWorkspaceLive(record.workspace)) return null;

  void prisma.workspaceApiKey
    .update({ where: { id: record.id }, data: { lastUsedAt: new Date() } })
    .catch(() => undefined);

  return {
    apiKeyId: record.id,
    workspace: record.workspace,
  };
}
