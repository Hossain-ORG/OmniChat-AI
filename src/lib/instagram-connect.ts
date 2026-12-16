import { prisma } from "@/lib/prisma";
import { claimPageBonus, releasePageFromDeletedWorkspace } from "@/lib/free-credits";

export type InstagramAccount = { id: string; username: string | null; accessToken: string };

/**
 * Connect (or refresh) an Instagram account in a workspace. One account = one business: returns
 * "elsewhere" when another live business has it. Returns the free credits withdrawn on a new connect.
 */
export async function connectInstagramAccount(
  workspaceId: string,
  account: InstagramAccount,
): Promise<{ ok: true; withdrawn: number } | { ok: false; reason: "elsewhere" }> {
  const displayName = account.username ? `@${account.username}` : `Instagram (${account.id})`;
  await releasePageFromDeletedWorkspace("INSTAGRAM", account.id);
  const existing = await prisma.channel.findUnique({
    where: { type_externalId: { type: "INSTAGRAM", externalId: account.id } },
  });
  if (existing && existing.workspaceId !== workspaceId) return { ok: false, reason: "elsewhere" };
  if (existing) {
    await prisma.channel.update({
      where: { id: existing.id },
      data: { name: displayName, accessToken: account.accessToken, isActive: true },
    });
    return { ok: true, withdrawn: 0 };
  }
  await prisma.channel.create({
    data: { workspaceId, type: "INSTAGRAM", name: displayName, externalId: account.id, accessToken: account.accessToken, isActive: true },
  });
  return { ok: true, withdrawn: await claimPageBonus(workspaceId, "INSTAGRAM", account.id) };
}

/** Whether another live business already has this Instagram account (one account = one business). */
export async function instagramConnectedElsewhere(workspaceId: string, instagramId: string): Promise<boolean> {
  const existing = await prisma.channel.findUnique({
    where: { type_externalId: { type: "INSTAGRAM", externalId: instagramId } },
    select: { workspaceId: true, workspace: { select: { deletionRequestedAt: true, deletedAt: true } } },
  });
  return Boolean(existing && existing.workspaceId !== workspaceId && !existing.workspace.deletionRequestedAt && !existing.workspace.deletedAt);
}
