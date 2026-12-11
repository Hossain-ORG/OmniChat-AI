import type { Prisma } from "@prisma/client";
import { env } from "@/lib/env";
import { slugify } from "@/lib/utils";
import { generatePublicKey, randomToken } from "@/lib/tokens";

/**
 * Provision a new tenant for a user: workspace + OWNER membership + website chat channel +
 * welcome free credits (with a ledger row). Runs inside the caller's transaction.
 */
export async function provisionWorkspace(
  tx: Prisma.TransactionClient,
  params: { userId: string; businessName: string },
): Promise<{ workspaceId: string }> {
  const credits = env.defaultFreeCredits;
  const workspace = await tx.workspace.create({
    data: {
      name: params.businessName,
      slug: `${slugify(params.businessName) || "shop"}-${randomToken(4).toLowerCase().replace(/[^a-z0-9]/g, "x")}`,
      publicKey: generatePublicKey(),
      freeCredits: credits,
      onboardingCompleted: false,
      memberships: { create: { userId: params.userId, role: "OWNER" } },
      channels: { create: { type: "WEB", name: "Website Chat" } },
    },
  });
  if (credits > 0) {
    await tx.creditTransaction.create({
      data: { workspaceId: workspace.id, type: "BONUS", bucket: "FREE", amount: credits, note: "Welcome bonus free credits" },
    });
  }
  return { workspaceId: workspace.id };
}
