"use server";

import { revalidatePath } from "next/cache";
import { prisma, isUniqueViolation } from "@/lib/prisma";
import { requireWorkspace } from "@/lib/auth";
import { addPaidCredits } from "@/lib/credits";
import { env } from "@/lib/env";
import { MetaApiError, verifyPageAccessToken } from "@/lib/meta";
import { generatePublicKey } from "@/lib/tokens";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { channelIdSchema, metaChannelSchema } from "@/lib/validations/channel";

export async function connectMetaChannelAction(input: unknown): Promise<ActionResult> {
  const { workspace } = await requireWorkspace();
  const v = validate(metaChannelSchema, input);
  if (!v.success) return v.result;

  try {
    await prisma.channel.create({ data: { ...v.data, workspaceId: workspace.id } });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, message: "This account is already connected.", fieldErrors: { externalId: ["Already connected to a workspace"] } };
    }
    throw error;
  }
  revalidatePath("/dashboard/channels");
  return { ok: true, message: `${v.data.type === "MESSENGER" ? "Messenger" : "Instagram"} channel connected` };
}

export async function verifyChannelTokenAction(input: unknown): Promise<ActionResult> {
  const { workspace } = await requireWorkspace();
  const v = validate(channelIdSchema, input);
  if (!v.success) return v.result;

  const channel = await prisma.channel.findFirst({ where: { id: v.data.id, workspaceId: workspace.id } });
  if (!channel?.accessToken) return fail("No access token stored for this channel");
  try {
    const page = await verifyPageAccessToken(channel.accessToken);
    return { ok: true, message: `Token valid → ${page.name} (${page.id})` };
  } catch (error) {
    return fail(error instanceof MetaApiError ? `Meta: ${error.message}` : "Could not reach the Meta Graph API");
  }
}

export async function toggleChannelAction(input: unknown): Promise<ActionResult> {
  const { workspace } = await requireWorkspace();
  const v = validate(channelIdSchema, input);
  if (!v.success) return v.result;

  const channel = await prisma.channel.findFirst({ where: { id: v.data.id, workspaceId: workspace.id } });
  if (!channel) return fail("Channel not found");
  await prisma.channel.update({ where: { id: channel.id }, data: { isActive: !channel.isActive } });
  revalidatePath("/dashboard/channels");
  return { ok: true, message: `${channel.name} ${channel.isActive ? "disabled" : "enabled"}` };
}

export async function deleteChannelAction(input: unknown): Promise<ActionResult> {
  const { workspace } = await requireWorkspace();
  const v = validate(channelIdSchema, input);
  if (!v.success) return v.result;

  const result = await prisma.channel.deleteMany({ where: { id: v.data.id, workspaceId: workspace.id, type: { not: "WEB" } } });
  if (result.count === 0) return fail("Channel not found (the website channel cannot be removed)");
  revalidatePath("/dashboard/channels");
  return { ok: true, message: "Channel disconnected" };
}

export async function addTestCreditsAction(): Promise<ActionResult> {
  if (!env.allowTestCredits) return fail("Test credits are disabled on this server");
  const { workspace } = await requireWorkspace();
  if (workspace.status === "SUSPENDED") return fail("This workspace is suspended");
  await addPaidCredits(workspace.id, 100, "Test credits added from dashboard");
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "100 test credits added" };
}

export async function regeneratePublicKeyAction(): Promise<ActionResult> {
  const { workspace } = await requireWorkspace();
  await prisma.workspace.update({ where: { id: workspace.id }, data: { publicKey: generatePublicKey() } });
  revalidatePath("/dashboard/channels");
  return { ok: true, message: "New widget key generated — update your embed snippet" };
}
