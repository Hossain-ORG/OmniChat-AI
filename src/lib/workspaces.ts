import type { Prisma } from "@prisma/client";
import { env } from "@/lib/env";
import { slugify } from "@/lib/utils";
import { generatePublicKey, randomToken } from "@/lib/tokens";
import { emailKey } from "@/lib/email-key";

/**
 * Provision a new tenant for a user: workspace + OWNER membership + website chat channel, and the
 * welcome free credits (with a ledger row) only the first time this email (normalised) opens a business.
 * Runs inside the caller's transaction.
 */
export async function provisionWorkspace(
  tx: Prisma.TransactionClient,
  params: { userId: string; email: string; businessName: string },
): Promise<{ workspaceId: string; freeCredits: number }> {
  const workspace = await tx.workspace.create({
    data: {
      name: params.businessName,
      slug: `${slugify(params.businessName) || "shop"}-${randomToken(4).toLowerCase().replace(/[^a-z0-9]/g, "x")}`,
      publicKey: generatePublicKey(),
      freeCredits: 0,
      onboardingCompleted: false,
      memberships: { create: { userId: params.userId, role: "OWNER" } },
      channels: { create: { type: "WEB", name: "Website Chat" } },
    },
  });

  const credits = env.defaultFreeCredits;
  if (credits <= 0) return { workspaceId: workspace.id, freeCredits: 0 };
  // The claim's primary key makes this safe against two sign-ups racing for the same email.
  const claimed = await tx.freeCreditClaim.createMany({
    data: [{ emailKey: emailKey(params.email), workspaceId: workspace.id, amount: credits }],
    skipDuplicates: true,
  });
  if (claimed.count === 0) return { workspaceId: workspace.id, freeCredits: 0 };
  await tx.workspace.update({ where: { id: workspace.id }, data: { freeCredits: credits } });
  await tx.creditTransaction.create({
    data: { workspaceId: workspace.id, type: "BONUS", bucket: "FREE", amount: credits, note: "Welcome bonus free credits" },
  });
  return { workspaceId: workspace.id, freeCredits: credits };
}
