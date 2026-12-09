"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma, isUniqueViolation } from "@/lib/prisma";
import { clearMetaPickToken, getMetaPickToken, requireWorkspace } from "@/lib/auth";
import { addPaidCredits } from "@/lib/credits";
import { env } from "@/lib/env";
import { MetaApiError, subscribePageToApp, verifyPageAccessToken } from "@/lib/meta";
import { clearPendingMetaPages, getPendingMetaPages } from "@/lib/meta-pending";
import { generatePublicKey } from "@/lib/tokens";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { channelIdSchema, metaChannelSchema } from "@/lib/validations/channel";

const selectPagesSchema = z.object({
  pageIds: z.array(z.string().min(1)).min(1, "Select at least one Facebook Page to connect"),
});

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
    const info = await verifyPageAccessToken(channel.accessToken, channel.externalId, channel.type);
    const subNote = info.subscribed === true ? " · Webhook active" : info.subscribed === false ? " · Webhook not subscribed" : "";
    return { ok: true, message: `Token valid → ${channel.name} (${info.id})${subNote}` };
  } catch (error) {
    return fail(error instanceof MetaApiError ? `Meta: ${error.message}` : "Could not reach the Meta Graph API");
  }
}

export async function connectSelectedMetaPagesAction(input: unknown): Promise<ActionResult<{ count: number }>> {
  const { workspace, user } = await requireWorkspace();
  const v = validate(selectPagesSchema, input);
  if (!v.success) return v.result;

  const pickToken = await getMetaPickToken();
  if (!pickToken) return fail("Page selection session expired. Please click Continue with Facebook again.");

  const pages = getPendingMetaPages(pickToken, user.id, workspace.id);
  if (!pages) return fail("Page selection session expired. Please click Continue with Facebook again.");

  const selectedSet = new Set(v.data.pageIds);
  const chosen = pages.filter((p) => selectedSet.has(p.id));
  if (chosen.length === 0) return fail("Select at least one valid Page.");

  let connectedCount = 0;
  for (const page of chosen) {
    const existingPage = await prisma.channel.findUnique({
      where: { type_externalId: { type: "MESSENGER", externalId: page.id } },
    });
    if (!existingPage) {
      await prisma.channel.create({
        data: {
          workspaceId: workspace.id,
          type: "MESSENGER",
          name: page.name,
          externalId: page.id,
          accessToken: page.accessToken,
          isActive: true,
        },
      });
      connectedCount++;
      await subscribePageToApp(page.id, page.accessToken);
    } else if (existingPage.workspaceId === workspace.id) {
      await prisma.channel.update({
        where: { id: existingPage.id },
        data: { name: page.name, accessToken: page.accessToken, isActive: true },
      });
      connectedCount++;
      await subscribePageToApp(page.id, page.accessToken);
    }

    if (page.instagram) {
      const igName = page.instagram.username ? `@${page.instagram.username}` : `${page.name} (Instagram)`;
      const existingIg = await prisma.channel.findUnique({
        where: { type_externalId: { type: "INSTAGRAM", externalId: page.instagram.id } },
      });
      if (!existingIg) {
        await prisma.channel.create({
          data: {
            workspaceId: workspace.id,
            type: "INSTAGRAM",
            name: igName,
            externalId: page.instagram.id,
            accessToken: page.accessToken,
            isActive: true,
          },
        });
        connectedCount++;
      } else if (existingIg.workspaceId === workspace.id) {
        await prisma.channel.update({
          where: { id: existingIg.id },
          data: { name: igName, accessToken: page.accessToken, isActive: true },
        });
        connectedCount++;
      }
    }
  }

  clearPendingMetaPages(pickToken);
  await clearMetaPickToken();
  revalidatePath("/dashboard/channels");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: `${connectedCount} channel(s) connected & webhook activated!`,
    data: { count: connectedCount },
  };
}

export async function cancelMetaPageSelectionAction(): Promise<ActionResult> {
  const pickToken = await getMetaPickToken();
  if (pickToken) clearPendingMetaPages(pickToken);
  await clearMetaPickToken();
  revalidatePath("/dashboard/channels");
  return { ok: true, message: "Selection cancelled" };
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
