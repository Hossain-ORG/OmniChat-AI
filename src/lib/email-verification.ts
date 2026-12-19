import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { emailLang, sendEmail, verifyEmailEmail, type EmailLang } from "@/lib/email";

export const VERIFY_TOKEN_HOURS = 24;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Create a fresh confirmation link (older unused links stop working) and email it. Returns false if sending failed. */
export async function sendVerificationEmail(user: { id: string; name: string; email: string; uiLanguage?: string }): Promise<boolean> {
  const token = randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  await prisma.$transaction([
    prisma.emailVerificationToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
    prisma.emailVerificationToken.create({
      data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + VERIFY_TOKEN_HOURS * 3_600_000) },
    }),
  ]);
  const link = `${env.appUrl}/verify-email/confirm?token=${token}`;
  return sendEmail({ to: user.email, ...verifyEmailEmail({ name: user.name, link, hours: VERIFY_TOKEN_HOURS, lang: await resolveLang(user) }), refId: tokenHash.slice(0, 16) });
}

/** The token row, but only while it is unused and unexpired. */
export async function findValidVerifyToken(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const row = await prisma.emailVerificationToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!row || row.usedAt || row.expiresAt.getTime() < Date.now()) return null;
  return row;
}

/** The account's saved language; looked up when the caller didn't pass it. */
async function resolveLang(user: { id: string; uiLanguage?: string }): Promise<EmailLang> {
  if (user.uiLanguage) return emailLang(user.uiLanguage);
  const row = await prisma.user.findUnique({ where: { id: user.id }, select: { uiLanguage: true } });
  return emailLang(row?.uiLanguage);
}
