"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  clearDeletedAccountNotice,
  createSession,
  destroySession,
  homePathFor,
  isSuperAdmin,
  readDeletedAccountNotice,
  requireUser,
  setActiveWorkspace,
} from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { provisionWorkspace } from "@/lib/workspaces";
import { TEAM_TX_OPTIONS, canAddWorkspace, normalizeEmail } from "@/lib/team";
import { joinPendingInviteForEmail } from "@/lib/team-join";
import { ACCOUNT_SELF_RESTORE_DAYS, WORKSPACE_LIMIT_BN, WORKSPACE_LIMIT_EN, deletionPhase } from "@/lib/account-lifecycle";
import { purgeUser, requestAccountDeletion, restoreAccount } from "@/lib/account-deletion";
import { logActivity } from "@/lib/activity";

/*
 * Account lifecycle (docs/next-module-account-lifecycle.md): what a signed-in user with no
 * workspace can do from /welcome. Every action works on the caller's own account only.
 */

const businessSchema = z.object({
  businessName: z.string().trim().min(2, "ব্যবসার নাম কমপক্ষে ২ অক্ষরের হতে হবে").max(80, "ব্যবসার নাম অনেক লম্বা"),
});

/** Open the caller's own business. One workspace per email: refused when they're already in one. */
export async function createOwnBusinessAction(input: unknown): Promise<ActionResult<{ redirectTo: string; freeCredits: number }>> {
  const [user, lang] = await Promise.all([requireUser(), getLang()]);
  const bn = lang === "bn";
  const v = validate(businessSchema, input);
  if (!v.success) return v.result;

  const [byUser, byIp] = await Promise.all([
    rateLimit(`own-business:${user.id}`, 3, 60 * 60_000),
    rateLimit(`own-business-ip:${clientIp(await headers())}`, 10, 60 * 60_000),
  ]);
  if (!byUser.allowed || !byIp.allowed) return fail(bn ? "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।" : "Too many attempts. Try again later.");

  let created: { workspaceId: string; freeCredits: number } | null = null;
  try {
    created = await prisma.$transaction(async (tx) => {
      if (!(await canAddWorkspace(user.id, tx))) return null;
      return provisionWorkspace(tx, { userId: user.id, email: user.email, businessName: v.data.businessName });
    }, TEAM_TX_OPTIONS);
  } catch (error) {
    console.error("[lifecycle] create business failed:", error);
    return fail(bn ? "ব্যবসা খোলা যায়নি। আবার চেষ্টা করুন।" : "Couldn't create the business. Please try again.");
  }
  if (!created) return fail(bn ? WORKSPACE_LIMIT_BN : WORKSPACE_LIMIT_EN);

  await setActiveWorkspace(created.workspaceId);
  await logActivity({ workspaceId: created.workspaceId, actorUserId: user.id, action: "workspace.create", summary: v.data.businessName });
  revalidatePath("/", "layout");
  const credits = created.freeCredits;
  return {
    ok: true,
    message:
      credits > 0
        ? bn
          ? `ব্যবসা খোলা হয়েছে! ${credits} ফ্রি ক্রেডিট দেওয়া হয়েছে।`
          : `Your business is ready! ${credits} free credits added.`
        : bn
          ? "ব্যবসা খোলা হয়েছে!"
          : "Your business is ready!",
    data: { redirectTo: "/dashboard", freeCredits: credits },
  };
}

/** Accept the newest still-valid invite for the caller's email (shown on /welcome when one exists). */
export async function joinMyPendingInviteAction(): Promise<ActionResult<{ redirectTo: string }>> {
  const [user, lang] = await Promise.all([requireUser(), getLang()]);
  const bn = lang === "bn";
  if (!(await canAddWorkspace(user.id))) return fail(bn ? WORKSPACE_LIMIT_BN : WORKSPACE_LIMIT_EN);
  const joined = await joinPendingInviteForEmail(user);
  if (!joined) return fail(bn ? "ইনভাইটটি আর কাজ করছে না। মালিকের কাছে নতুন লিংক চেয়ে নিন।" : "That invite no longer works. Ask the owner for a new link.");
  await setActiveWorkspace(joined);
  revalidatePath("/", "layout");
  return { ok: true, message: bn ? "টিমে যোগ দিয়েছেন!" : "You joined the team!", data: { redirectTo: "/dashboard" } };
}

// ---------------------------------------------------------------------------
// Account deletion
// ---------------------------------------------------------------------------

const deleteSchema = z.object({ confirmEmail: z.string().trim().max(254) });

/** The signed-in user deletes their own account (soft: see requestAccountDeletion). They type their email to confirm. */
export async function requestAccountDeletionAction(input: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  const [user, lang] = await Promise.all([requireUser(), getLang()]);
  const bn = lang === "bn";
  const v = validate(deleteSchema, input);
  if (!v.success) return v.result;
  if (normalizeEmail(v.data.confirmEmail) !== normalizeEmail(user.email)) {
    const msg = bn ? "ইমেইলটি মেলেনি" : "The email doesn't match";
    return { ok: false, message: msg, fieldErrors: { confirmEmail: [msg] } };
  }
  if (isSuperAdmin(user)) return fail(bn ? "প্ল্যাটফর্ম অ্যাডমিনের অ্যাকাউন্ট এখান থেকে ডিলিট করা যায় না।" : "A platform admin account can't be deleted here.");

  await requestAccountDeletion(user.id);
  await destroySession();
  return {
    ok: true,
    message: bn
      ? `অ্যাকাউন্ট ডিলিট করা হয়েছে। ${ACCOUNT_SELF_RESTORE_DAYS} দিনের মধ্যে লগইন করলে ফিরিয়ে আনতে পারবেন।`
      : `Account deleted. Log in within ${ACCOUNT_SELF_RESTORE_DAYS} days to restore it.`,
    data: { redirectTo: "/login" },
  };
}

/** From /account-deleted, after a correct login: restore within the self-restore window. */
export async function restoreMyAccountAction(): Promise<ActionResult<{ redirectTo: string }>> {
  const lang = await getLang();
  const bn = lang === "bn";
  const userId = await readDeletedAccountNotice();
  const user = userId ? await prisma.user.findUnique({ where: { id: userId } }) : null;
  if (!user || user.status !== "DELETION_PENDING" || !user.deletionRequestedAt) {
    return fail(bn ? "সময় শেষ হয়ে গেছে। আবার লগইন করুন।" : "This page expired. Please log in again.");
  }
  if (deletionPhase(user.deletionRequestedAt) !== "self_restore") {
    return fail(bn ? "নিজে ফিরিয়ে আনার সময় শেষ। সাপোর্টে যোগাযোগ করুন।" : "The self-restore window is over. Please contact support.");
  }
  const { workspaceId } = await restoreAccount(user.id);
  await clearDeletedAccountNotice();
  await createSession(user.id);
  if (workspaceId) await setActiveWorkspace(workspaceId);
  return {
    ok: true,
    message: bn
      ? "অ্যাকাউন্ট আবার চালু হয়েছে! Facebook / Instagram পেজ থাকলে চ্যানেল পেজ থেকে আবার কানেক্ট করুন।"
      : "Your account is back! If you use Facebook / Instagram, connect the pages again from Channels.",
    data: { redirectTo: await homePathFor(user) },
  };
}

/**
 * From /account-deleted, after the self-restore window: delete the old account's data now and continue with a
 * fresh account on the same email and sign-in method. No free credits: this email already had them.
 */
export async function startFreshAction(): Promise<ActionResult<{ redirectTo: string }>> {
  const lang = await getLang();
  const bn = lang === "bn";
  const userId = await readDeletedAccountNotice();
  const old = userId ? await prisma.user.findUnique({ where: { id: userId } }) : null;
  if (!old || old.status !== "DELETION_PENDING" || !old.deletionRequestedAt) {
    return fail(bn ? "সময় শেষ হয়ে গেছে। আবার লগইন করুন।" : "This page expired. Please log in again.");
  }
  if (deletionPhase(old.deletionRequestedAt) === "self_restore") {
    return fail(bn ? "আপনি এখনো অ্যাকাউন্টটি ফিরিয়ে আনতে পারেন।" : "You can still restore this account.");
  }
  const login = { email: old.email, name: old.name, passwordHash: old.passwordHash, googleId: old.googleId, image: old.image };
  await purgeUser(old.id);
  const fresh = await prisma.user.create({ data: { ...login, emailVerified: true } });
  await clearDeletedAccountNotice();
  await createSession(fresh.id);
  return {
    ok: true,
    message: bn ? "নতুন করে শুরু করুন! আগের অ্যাকাউন্টের সব ডেটা মুছে ফেলা হয়েছে।" : "A fresh start! The old account's data has been deleted.",
    data: { redirectTo: "/welcome" },
  };
}

/** Leave /account-deleted without restoring. */
export async function keepDeletedAction(): Promise<void> {
  await clearDeletedAccountNotice();
  redirect("/login");
}
