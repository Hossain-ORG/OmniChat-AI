"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSuperAdminOrNull } from "@/lib/auth";
import { adminAdjustCredits, CreditAdjustmentError } from "@/lib/credits";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { localDigits } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";
import { formatNumber } from "@/lib/utils";
import {
  creditAdjustmentSchema,
  moderatorLimitSchema,
  planLimitsSchema,
  channelRefSchema,
  userIdSchema,
  workspaceLimitSchema,
  workspaceStatusSchema,
} from "@/lib/validations/admin";
import { freePlanModeratorLimit } from "@/lib/team";
import { MAX_WORKSPACES_PER_USER } from "@/lib/account-lifecycle";
import { purgeUser, restoreAccount } from "@/lib/account-deletion";

const FORBIDDEN = "You don't have permission to do that.";

export async function adjustCreditsAction(input: unknown): Promise<ActionResult> {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  const n = (num: number) => localDigits(formatNumber(num), lang);
  if (!admin) return fail(bn ? "আপনার এই কাজটি করার অনুমতি নেই।" : FORBIDDEN);
  const v = validate(creditAdjustmentSchema, input);
  if (!v.success) return v.result;

  try {
    const balance = await adminAdjustCredits({ ...v.data, actorUserId: admin.id });
    revalidatePath("/admin", "layout");
    const bucketLabel = v.data.bucket === "FREE" ? (bn ? "ফ্রি" : "free") : (bn ? "পেইড" : "paid");
    const totalNow = balance.freeCredits + balance.paidCredits;
    if (bn) {
      const actionText = v.data.direction === "GRANT" ? "যোগ করা হয়েছে" : "কাটা হয়েছে";
      return {
        ok: true,
        message: `${n(v.data.amount)}টি ${bucketLabel} ক্রেডিট ${actionText} · বর্তমান ব্যালেন্স ${n(totalNow)}`,
      };
    }
    const verb = v.data.direction === "GRANT" ? "Granted" : "Deducted";
    return {
      ok: true,
      message: `${verb} ${v.data.amount} ${bucketLabel} credits · balance now ${totalNow}`,
    };
  } catch (error) {
    if (error instanceof CreditAdjustmentError) {
      let msg = error.message;
      if (bn && error.details) {
        if (error.details.code === "INVALID_AMOUNT") {
          msg = "ক্রেডিটের পরিমাণ অবশ্যই ০-এর বেশি পূর্ণসংখ্যা হতে হবে।";
        } else if (error.details.code === "NOT_FOUND") {
          msg = "ওয়ার্কস্পেস পাওয়া যায়নি।";
        } else if (error.details.code === "INSUFFICIENT") {
          const bucketLabel = error.details.bucket === "FREE" ? "ফ্রি" : "পেইড";
          msg = `${n(error.details.amount)} ক্রেডিট কাটা যাবে না: মাত্র ${n(error.details.available)}টি ${bucketLabel} ক্রেডিট আছে।`;
        }
      }
      return { ok: false, message: msg, fieldErrors: { amount: [msg] } };
    }
    throw error;
  }
}

export async function setWorkspaceStatusAction(input: unknown): Promise<ActionResult> {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  if (!admin) return fail(bn ? "আপনার এই কাজটি করার অনুমতি নেই।" : FORBIDDEN);
  const v = validate(workspaceStatusSchema, input);
  if (!v.success) return v.result;
  const { workspaceId, status, reason } = v.data;

  const workspace = await prisma.workspace.findUnique({ where: { id: workspaceId }, select: { name: true } });
  if (!workspace) return fail(bn ? "ওয়ার্কস্পেস পাওয়া যায়নি" : "Workspace not found");

  await prisma.workspace.update({
    where: { id: workspaceId },
    data:
      status === "SUSPENDED"
        ? { status, suspendedReason: reason, suspendedAt: new Date() }
        : { status, suspendedReason: null, suspendedAt: null },
  });
  console.info(`[admin] ${admin.email} set workspace ${workspaceId} → ${status}${reason ? ` (${reason})` : ""}`);
  revalidatePath("/admin", "layout");
  return {
    ok: true,
    message: bn
      ? `${workspace.name} ${status === "SUSPENDED" ? "সাসপেন্ড করা হয়েছে" : "পুনরায় সক্রিয় করা হয়েছে"}`
      : `${workspace.name} ${status === "SUSPENDED" ? "suspended" : "re-activated"}`,
  };
}

/** Super-admin: change how many moderators one workspace may have (null = back to the default). */
export async function setModeratorLimitAction(input: unknown): Promise<ActionResult> {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  if (!admin) return fail(bn ? "আপনার এই কাজটি করার অনুমতি নেই।" : FORBIDDEN);
  const v = validate(moderatorLimitSchema, input);
  if (!v.success) return v.result;
  const { workspaceId, maxModerators } = v.data;

  const updated = await prisma.workspace
    .update({ where: { id: workspaceId }, data: { maxModerators }, select: { id: true } })
    .catch(() => null);
  if (!updated) return fail(bn ? "ওয়ার্কস্পেস পাওয়া যায়নি" : "Workspace not found");
  console.info(`[admin] ${admin.email} set workspace ${workspaceId} maxModerators → ${maxModerators ?? "default"}`);
  revalidatePath(`/admin/workspaces/${workspaceId}`);
  const effective = maxModerators ?? (await freePlanModeratorLimit());
  return {
    ok: true,
    message: bn ? `মডারেটর সীমা এখন ${localDigits(effective, lang)} জন` : `Moderator limit is now ${effective}`,
  };
}

/** Super-admin Settings: free plan limits (moderators per business). Per-workspace overrides still win. */
export async function savePlanLimitsAction(input: unknown): Promise<ActionResult> {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  if (!admin) return fail(bn ? "আপনার এই কাজটি করার অনুমতি নেই।" : FORBIDDEN);
  const v = validate(planLimitsSchema, input);
  if (!v.success) return v.result;
  const { freePlanMaxModerators } = v.data;
  await prisma.platformBillingSetting.upsert({
    where: { id: "default" },
    create: { id: "default", freePlanMaxModerators },
    update: { freePlanMaxModerators },
  });
  console.info(`[admin] ${admin.email} set freePlanMaxModerators → ${freePlanMaxModerators}`);
  revalidatePath("/admin/settings");
  revalidatePath("/admin/workspaces", "layout");
  revalidatePath("/dashboard/team", "layout");
  return {
    ok: true,
    message: bn
      ? `ফ্রি প্ল্যানে এখন প্রতি বিজনেসে ${localDigits(freePlanMaxModerators, lang)} জন মডারেটর`
      : `Free plan now allows ${freePlanMaxModerators} moderators per business`,
  };
}

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

/** Support restores a deleted account (any time before the purge), e.g. after the user emailed. */
export async function adminRestoreAccountAction(input: unknown): Promise<ActionResult> {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  if (!admin) return fail(bn ? "আপনার এই কাজটি করার অনুমতি নেই।" : FORBIDDEN);
  const v = validate(userIdSchema, input);
  if (!v.success) return v.result;
  const user = await prisma.user.findUnique({ where: { id: v.data.userId }, select: { email: true, status: true } });
  if (user?.status !== "DELETION_PENDING") return fail(bn ? "এই অ্যাকাউন্ট ফেরত আনা যাবে না।" : "This account can't be restored.");
  await restoreAccount(v.data.userId);
  console.info(`[admin] ${admin.email} restored account ${user.email}`);
  revalidatePath("/admin/users");
  return {
    ok: true,
    message: bn
      ? `${user.email} আবার চালু হয়েছে। Facebook / Instagram পেজ তাঁকে আবার কানেক্ট করতে হবে।`
      : `${user.email} is active again. They need to connect Facebook / Instagram pages again.`,
  };
}

/** Purge a deleted account now instead of waiting for day 30. */
export async function adminPurgeAccountAction(input: unknown): Promise<ActionResult> {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  if (!admin) return fail(bn ? "আপনার এই কাজটি করার অনুমতি নেই।" : FORBIDDEN);
  const v = validate(userIdSchema, input);
  if (!v.success) return v.result;
  const user = await prisma.user.findUnique({ where: { id: v.data.userId }, select: { email: true } });
  const purged = await purgeUser(v.data.userId);
  if (!purged) return fail(bn ? "শুধু ডিলিটের অপেক্ষায় থাকা অ্যাকাউন্ট মোছা যায়।" : "Only accounts waiting for deletion can be purged.");
  console.info(`[admin] ${admin.email} purged account ${user?.email}`);
  revalidatePath("/admin/users");
  return { ok: true, message: bn ? "অ্যাকাউন্টের ডেটা স্থায়ীভাবে মুছে ফেলা হয়েছে" : "The account's data was deleted for good" };
}

/** How many workspaces (own + teams) one account may be in; null = back to the default (1). */
export async function setWorkspaceLimitAction(input: unknown): Promise<ActionResult> {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  if (!admin) return fail(bn ? "আপনার এই কাজটি করার অনুমতি নেই।" : FORBIDDEN);
  const v = validate(workspaceLimitSchema, input);
  if (!v.success) return v.result;
  const updated = await prisma.user
    .update({ where: { id: v.data.userId }, data: { maxWorkspaces: v.data.maxWorkspaces }, select: { email: true } })
    .catch(() => null);
  if (!updated) return fail(bn ? "ইউজার পাওয়া যায়নি" : "User not found");
  console.info(`[admin] ${admin.email} set ${updated.email} maxWorkspaces → ${v.data.maxWorkspaces ?? "default"}`);
  revalidatePath("/admin/users");
  const effective = v.data.maxWorkspaces ?? MAX_WORKSPACES_PER_USER;
  return {
    ok: true,
    message: bn ? `এই অ্যাকাউন্ট এখন ${localDigits(effective, lang)}টি ওয়ার্কস্পেসে থাকতে পারবে` : `This account may now be in ${effective} workspace(s)`,
  };
}

/** Support frees a page stuck in another business (the merchant there can't or won't remove it). */
export async function adminDisconnectChannelAction(input: unknown): Promise<ActionResult> {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  if (!admin) return fail(bn ? "আপনার এই কাজটি করার অনুমতি নেই।" : FORBIDDEN);
  const v = validate(channelRefSchema, input);
  if (!v.success) return v.result;
  const channel = await prisma.channel.findUnique({
    where: { id: v.data.channelId },
    select: { id: true, type: true, name: true, externalId: true, workspaceId: true },
  });
  if (!channel || channel.type === "WEB") return fail(bn ? "চ্যানেল পাওয়া যায়নি" : "Channel not found");
  await prisma.channel.delete({ where: { id: channel.id } });
  console.info(`[admin] ${admin.email} disconnected ${channel.type} ${channel.externalId} from workspace ${channel.workspaceId}`);
  revalidatePath(`/admin/workspaces/${channel.workspaceId}`);
  return { ok: true, message: bn ? `${channel.name} ডিসকানেক্ট হয়েছে` : `${channel.name} disconnected` };
}
