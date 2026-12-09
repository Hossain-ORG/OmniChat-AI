import { randomBytes } from "node:crypto";

/** Server-only random helpers (kept out of utils.ts so client components can import utils). */
export function randomToken(bytes = 12): string {
  return randomBytes(bytes).toString("base64url");
}

export function generatePublicKey(): string {
  return `pk_${randomBytes(16).toString("hex")}`;
}
