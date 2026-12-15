"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma, isUniqueViolation } from "@/lib/prisma";
import { clearMetaPickToken, getMetaPickPages, requireModuleAction } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { getLang } from "@/lib/i18n-server";
import { MetaApiError, subscribePageToApp, verifyPageAccessToken, type MetaManagedPage } from "@/lib/meta";
import { generatePublicKey } from "@/lib/tokens";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { channelIdSchema, getMetaChannelSchema } from "@/lib/validations/channel";

const selectPagesSchema = z.object({
  pageIds: z.array(z.string().min(1)).min(1, "Select at least one Facebook Page to connect"),
});

export async function connectMetaChannelAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("channels"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(getMetaChannelSchema(lang), input);
  if (!v.success) return v.result;

  try {
    await prisma.channel.create({ data: { ...v.data, workspaceId: workspace.id } });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        message: bn ? "এই অ্যাকাউন্টটি ইতিমধ্যে কানেক্টেড আছে।" : "This account is already connected.",
        fieldErrors: { externalId: [bn ? "ইতিমধ্যে অন্য ওয়ার্কস্পেসে কানেক্টেড" : "Already connected to a workspace"] },
      };
    }
    throw error;
  }
  revalidatePath("/dashboard/channels");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "channel.connect", summary: v.data.name ?? "" });
  return {
    ok: true,
    message: bn
      ? `${v.data.type === "MESSENGER" ? "Messenger" : "Instagram"} চ্যানেল কানেক্ট হয়েছে`
      : `${v.data.type === "MESSENGER" ? "Messenger" : "Instagram"} channel connected`,
  };
}

export async function verifyChannelTokenAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("channels"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(channelIdSchema, input);
  if (!v.success) return v.result;

  const channel = await prisma.channel.findFirst({ where: { id: v.data.id, workspaceId: workspace.id } });
  if (!channel?.accessToken) return fail(bn ? "এই চ্যানেলের অ্যাক্সেস টোকেন পাওয়া যায়নি" : "No access token stored for this channel");
  try {
    const metaChannelType = channel.type === "MESSENGER" || channel.type === "INSTAGRAM" ? channel.type : undefined;
    if (channel.type === "MESSENGER" && channel.externalId) {
      await subscribePageToApp(channel.externalId, channel.accessToken);
    }
    const info = await verifyPageAccessToken(channel.accessToken, channel.externalId, metaChannelType);
    const subNote =
      info.subscribed === true
        ? bn
          ? " · ওয়েবহুক চালু আছে"
          : " · Webhook active"
        : info.subscribed === false
          ? bn
            ? " · ওয়েবহুক সাবস্ক্রাইব করা নেই"
            : " · Webhook not subscribed"
          : "";
    return {
      ok: true,
      message: bn ? `টোকেন সঠিক → ${channel.name} (${info.id})${subNote}` : `Token valid → ${channel.name} (${info.id})${subNote}`,
    };
  } catch (error) {
    return fail(error instanceof MetaApiError ? `Meta: ${error.message}` : bn ? "Meta Graph API-তে যোগাযোগ করা যায়নি" : "Could not reach the Meta Graph API");
  }
}

export async function connectSelectedMetaPagesAction(input: unknown): Promise<ActionResult<{ count: number }>> {
  const [guard, lang] = await Promise.all([requireModuleAction("channels"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(selectPagesSchema, input);
  if (!v.success) return v.result;

  const pages = await getMetaPickPages<MetaManagedPage[]>();
  if (!pages) {
    return fail(bn ? "পেজ সিলেকশনের সময় শেষ হয়ে গেছে। আবার Continue with Facebook দিন।" : "Page selection session expired. Please click Continue with Facebook again.");
  }

  const selectedSet = new Set(v.data.pageIds);
  const chosen = pages.filter((p) => selectedSet.has(p.id));
  if (chosen.length === 0) return fail(bn ? "কমপক্ষে একটি বৈধ পেজ সিলেক্ট করুন।" : "Select at least one valid Page.");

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

  await clearMetaPickToken();
  revalidatePath("/dashboard/channels");
  revalidatePath("/dashboard");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "channel.connect", summary: chosen.map((p) => p.name).join(", ") });
  return {
    ok: true,
    message: bn ? `${connectedCount}টি চ্যানেল কানেক্ট ও ওয়েবহুক চালু হয়েছে!` : `${connectedCount} channel(s) connected & webhook activated!`,
    data: { count: connectedCount },
  };
}

export async function cancelMetaPageSelectionAction(): Promise<ActionResult> {
  const lang = await getLang();
  const bn = lang === "bn";
  await clearMetaPickToken();
  revalidatePath("/dashboard/channels");
  return { ok: true, message: bn ? "সিলেকশন বাতিল করা হয়েছে" : "Selection cancelled" };
}

export async function toggleChannelAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("channels"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(channelIdSchema, input);
  if (!v.success) return v.result;

  const channel = await prisma.channel.findFirst({ where: { id: v.data.id, workspaceId: workspace.id } });
  if (!channel) return fail(bn ? "চ্যানেল পাওয়া যায়নি" : "Channel not found");
  await prisma.channel.update({ where: { id: channel.id }, data: { isActive: !channel.isActive } });
  revalidatePath("/dashboard/channels");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "channel.toggle", summary: channel.name, targetType: "channel", targetId: v.data.id });
  return {
    ok: true,
    message: bn
      ? `${channel.name} ${channel.isActive ? "বন্ধ করা হয়েছে" : "চালু করা হয়েছে"}`
      : `${channel.name} ${channel.isActive ? "disabled" : "enabled"}`,
  };
}

export async function deleteChannelAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("channels"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(channelIdSchema, input);
  if (!v.success) return v.result;

  const result = await prisma.channel.deleteMany({ where: { id: v.data.id, workspaceId: workspace.id, type: { not: "WEB" } } });
  if (result.count === 0) return fail(bn ? "চ্যানেল পাওয়া যায়নি" : "Channel not found (the website channel cannot be removed)");
  revalidatePath("/dashboard/channels");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "channel.delete", summary: v.data.id, targetType: "channel", targetId: v.data.id });
  return { ok: true, message: bn ? "চ্যানেল ডিসকানেক্ট হয়েছে" : "Channel disconnected" };
}

export async function regeneratePublicKeyAction(): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("channels"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  await prisma.workspace.update({ where: { id: workspace.id }, data: { publicKey: generatePublicKey() } });
  revalidatePath("/dashboard/channels");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "channel.key", summary: "" });
  return { ok: true, message: bn ? "নতুন উইজেট কী তৈরি হয়েছে — আপনার এম্বেড কোড আপডেট করুন" : "New widget key generated — update your embed snippet" };
}
