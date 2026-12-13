import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";

/** Reset tokens are stored as SHA-256 hashes only; the raw token exists just in the emailed link. */
export function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** The token row, but only while it is unused and unexpired. */
export async function findValidResetToken(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const row = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashResetToken(token) } });
  if (!row || row.usedAt || row.expiresAt.getTime() < Date.now()) return null;
  return row;
}
