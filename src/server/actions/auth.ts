"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma, isUniqueViolation } from "@/lib/prisma";
import {
  createSession,
  destroySession,
  findSuspendedWorkspaceId,
  getSessionState,
  hashPassword,
  LIVE_MEMBERSHIP,
  homePathFor,
  readPendingInvite,
  clearPendingInvite,
  setActiveWorkspace,
  setDeletedAccountNotice,
  setSuspendedNotice,
  verifyPassword,
} from "@/lib/auth";
import { provisionWorkspace } from "@/lib/workspaces";
import { InviteError, TEAM_TX_OPTIONS, canAddWorkspace, findInviteByToken, inviteState, normalizeEmail } from "@/lib/team";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { localDigits } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";
import { randomBytes } from "node:crypto";
import { findValidResetToken, hashResetToken } from "@/lib/password-reset";
import { findValidVerifyToken, sendVerificationEmail } from "@/lib/email-verification";
import { env } from "@/lib/env";
import { emailLang, passwordResetEmail, sendEmail } from "@/lib/email";
import { joinPendingInviteForEmail } from "@/lib/team-join";
import {
  forgotPasswordSchema,
  inviteRegisterSchema,
  loginSchemaBn,
  registerSchema,
  resetPasswordSchema,
  verifyTokenSchema,
} from "@/lib/validations/auth";

export async function loginAction(input: unknown): Promise<ActionResult<{ redirectTo: string; suspended?: boolean }>> {
  // The login page is Bangla-only, so its messages are too.
  const lang = "bn" as const;
  const bn = true;
  const v = validate(loginSchemaBn, input);
  if (!v.success) return v.result;
  const { email, password } = v.data;

  // Per account (stops guessing one password) and per IP (stops spraying many accounts).
  const ip = clientIp(await headers());
  const [byEmail, byIp] = await Promise.all([
    rateLimit(`login:${email.toLowerCase()}`, 8, 10 * 60_000),
    rateLimit(`login-ip:${ip}`, 30, 10 * 60_000),
  ]);
  const limit = byEmail.allowed ? byIp : byEmail;
  if (!limit.allowed) {
    const mins = Math.ceil(limit.retryAfterSeconds / 60);
    return fail(
      bn
        ? `অনেকবার চেষ্টা করা হয়েছে। ${localDigits(mins, lang)} মিনিট পর আবার চেষ্টা করুন।`
        : `Too many attempts. Try again in ${mins} min.`,
    );
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (user && !user.passwordHash) {
    return {
      ok: false,
      message: bn ? "এই অ্যাকাউন্টে Google সাইন-ইন ব্যবহার করা হয়েছে।" : "This account uses Google sign-in.",
      fieldErrors: {
        password: [
          bn ? "এই অ্যাকাউন্টের জন্য “Google দিয়ে লগইন” ব্যবহার করুন, অথবা “পাসওয়ার্ড ভুলে গেছেন?” থেকে পাসওয়ার্ড সেট করুন" : "Use “Continue with Google” for this account",
        ],
      },
    };
  }
  if (!user?.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
    return {
      ok: false,
      message: bn ? "ইমেইল বা পাসওয়ার্ড সঠিক নয়।" : "Invalid email or password.",
      fieldErrors: { password: [bn ? "ইমেইল বা পাসওয়ার্ড সঠিক নয়" : "Invalid email or password"] },
    };
  }

  if (!user.emailVerified) {
    // Correct password but the email isn't confirmed yet: no session, send them to the "check your inbox" page.
    return {
      ok: true,
      message: "লগইন করার আগে ইমেইল কনফার্ম করুন। ইনবক্স আর Spam ফোল্ডার চেক করুন।",
      data: { redirectTo: `/verify-email?email=${encodeURIComponent(user.email)}` },
    };
  }

  if (user.status === "DELETION_PENDING") {
    // Right password on an account being deleted: no session; the next page offers to restore it.
    await setDeletedAccountNotice(user.id);
    return { ok: true, data: { redirectTo: "/account-deleted" } };
  }

  const suspendedWorkspaceId = await findSuspendedWorkspaceId(user);
  if (suspendedWorkspaceId) {
    // Right password, but the workspace is suspended: no session; the login page shows why and whom to contact.
    await setSuspendedNotice(suspendedWorkspaceId);
    return { ok: true, data: { redirectTo: "/login?suspended=1", suspended: true } };
  }

  await createSession(user.id);
  const membership = await prisma.membership.findFirst({ where: { userId: user.id, ...LIVE_MEMBERSHIP }, orderBy: { createdAt: "asc" } });
  if (membership) await setActiveWorkspace(membership.workspaceId);
  else {
    // Signed up from an invite and confirmed the email, but not in the team yet (e.g. got a new link): join now.
    const joined = await joinPendingInviteForEmail(user);
    if (joined) await setActiveWorkspace(joined);
  }
  // Came from a team invite: go back to it to accept (the account may have no workspace yet).
  const pendingInvite = await readPendingInvite();
  const pendingRow = pendingInvite ? await findInviteByToken(pendingInvite) : null;
  const inviteBlocked =
    pendingRow &&
    inviteState(pendingRow) === "valid" &&
    !(await prisma.membership.count({ where: { userId: user.id, workspaceId: pendingRow.workspaceId } })) &&
    !(await canAddWorkspace(user.id));
  if (pendingInvite && (inviteState(pendingRow) !== "valid" || inviteBlocked)) await clearPendingInvite();
  else if (pendingInvite) {
    return { ok: true, message: `স্বাগতম, ${user.name.split(" ")[0]}!`, data: { redirectTo: `/invite/${encodeURIComponent(pendingInvite)}` } };
  }
  const home = await homePathFor(user);
  const firstName = user.name.split(" ")[0];
  return {
    ok: true,
    message: bn ? `স্বাগতম, ${firstName}!` : `Welcome back, ${firstName}!`,
    data: { redirectTo: home },
  };
}

export async function registerAction(input: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  // The sign-up page is Bangla-only.
  // From a team invite: join that workspace instead of creating one, and get no free credits.
  const inviteToken = await readPendingInvite();
  const invite = inviteToken ? await findInviteByToken(inviteToken) : null;
  const fromInvite = invite && inviteState(invite) === "valid" ? invite : null;

  const v = fromInvite ? validate(inviteRegisterSchema, input) : validate(registerSchema, input);
  if (!v.success) return v.result;
  const { name, email, password, businessName } = v.data;
  if (fromInvite && normalizeEmail(email) !== normalizeEmail(fromInvite.email)) {
    return {
      ok: false,
      message: "ইনভাইটের ইমেইল দিয়েই অ্যাকাউন্ট খুলুন।",
      fieldErrors: { email: [`এই ইনভাইট ${fromInvite.email}-এর জন্য`] },
    };
  }

  const limit = await rateLimit(`register-ip:${clientIp(await headers())}`, 5, 60 * 60_000);
  if (!limit.allowed) {
    const mins = Math.ceil(limit.retryAfterSeconds / 60);
    return fail(`এই নেটওয়ার্ক থেকে অনেকগুলো অ্যাকাউন্ট খোলা হয়েছে। ${localDigits(mins, "bn")} মিনিট পর আবার চেষ্টা করুন।`);
  }

  let user: { id: string; name: string; email: string };
  try {
    const passwordHash = await hashPassword(password);
    const uiLanguage = await getLang();
    user = await prisma.$transaction(async (tx) => {
      // Invite sign-ups get no workspace of their own. They join the team only after confirming
      // the email (confirmEmailAction), so a leaked link can't add someone who doesn't own the inbox.
      const created = await tx.user.create({ data: { name, email, passwordHash, emailVerified: false, uiLanguage } });
      if (!fromInvite) await provisionWorkspace(tx, { userId: created.id, email: created.email, businessName: businessName || name });
      return { id: created.id, name: created.name, email: created.email };
    }, TEAM_TX_OPTIONS);
  } catch (error) {
    if (error instanceof InviteError) {
      return fail(
        error.code === "full"
          ? "এই টিমে আর জায়গা নেই। যিনি ইনভাইট করেছেন তাঁর সাথে যোগাযোগ করুন।"
          : "ইনভাইটটি আর কাজ করছে না। নতুন লিংক চেয়ে নিন।",
      );
    }
    if (isUniqueViolation(error)) {
      const existing = await prisma.user.findUnique({ where: { email }, select: { status: true } });
      if (existing?.status === "DELETION_PENDING") {
        return {
          ok: false,
          message: "এই ইমেইলের অ্যাকাউন্টটি ডিলিট হওয়ার প্রক্রিয়ায় আছে।",
          fieldErrors: {
            email: ["আগের পাসওয়ার্ড বা Google দিয়ে লগইন করুন। সেখান থেকে অ্যাকাউন্ট ফিরিয়ে আনতে বা নতুন করে শুরু করতে পারবেন।"],
          },
        };
      }
      return {
        ok: false,
        message: "এই ইমেইলটি আগেই রেজিস্টার করা হয়েছে।",
        fieldErrors: { email: ["এই ইমেইলে একটি অ্যাকাউন্ট আগেই আছে। লগইন করুন বা পাসওয়ার্ড রিসেট করুন।"] },
      };
    }
    throw error;
  }

  if (fromInvite) await clearPendingInvite();
  // No session yet: the account works (and an invite is accepted) only after the email is confirmed.
  const sent = await sendVerificationEmail(user);
  return {
    ok: true,
    message: fromInvite
      ? sent
        ? "অ্যাকাউন্ট তৈরি হয়েছে! ইমেইল কনফার্ম করলেই টিমে যোগ হবেন।"
        : "অ্যাকাউন্ট তৈরি হয়েছে, কিন্তু ইমেইল পাঠানো যায়নি। আবার পাঠান চাপুন। কনফার্ম করলেই টিমে যোগ হবেন।"
      : sent
        ? "অ্যাকাউন্ট তৈরি হয়েছে! ইমেইল কনফার্ম করার লিংক পাঠানো হয়েছে।"
        : "অ্যাকাউন্ট তৈরি হয়েছে, কিন্তু ইমেইল পাঠানো যায়নি। আবার পাঠান চাপুন।",
    data: { redirectTo: `/verify-email?email=${encodeURIComponent(user.email)}` },
  };
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}

// ---------------------------------------------------------------------------
// Forgot / reset password
// ---------------------------------------------------------------------------

const RESET_TOKEN_MINUTES = 30;


/**
 * Email a one-time reset link. Always answers the same way whether or not the email has an account,
 * so the form can't be used to find out who is registered.
 */
export async function requestPasswordResetAction(input: unknown): Promise<ActionResult> {
  const v = validate(forgotPasswordSchema, input);
  if (!v.success) return v.result;
  const { email } = v.data;

  const ip = clientIp(await headers());
  const [byEmail, byIp] = await Promise.all([
    rateLimit(`pwreset:${email}`, 3, 15 * 60_000),
    rateLimit(`pwreset-ip:${ip}`, 10, 15 * 60_000),
  ]);
  const limit = byEmail.allowed ? byIp : byEmail;
  if (!limit.allowed) {
    const mins = Math.ceil(limit.retryAfterSeconds / 60);
    return fail(`অনেকবার চেষ্টা করা হয়েছে। ${localDigits(mins, "bn")} মিনিট পর আবার চেষ্টা করুন।`);
  }

  const done: ActionResult = { ok: true, message: "ইমেইল পাঠানো হয়েছে। ইনবক্স আর Spam ফোল্ডার চেক করুন।" };

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true, uiLanguage: true } });
  if (!user) return done;

  const token = randomBytes(32).toString("hex");
  const tokenHash = hashResetToken(token);
  await prisma.$transaction([
    // Only the newest link works.
    prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
    prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + RESET_TOKEN_MINUTES * 60_000) },
    }),
  ]);

  const link = `${env.appUrl}/reset-password?token=${token}`;
  const sent = await sendEmail({
    to: user.email,
    ...passwordResetEmail({ name: user.name, link, minutes: RESET_TOKEN_MINUTES, lang: emailLang(user.uiLanguage) }),
    refId: tokenHash.slice(0, 16),
  });
  if (!sent) return fail("ইমেইল পাঠানো যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।");
  return done;
}

export async function resetPasswordAction(input: unknown): Promise<ActionResult> {
  const v = validate(resetPasswordSchema, input);
  if (!v.success) return v.result;
  const { token, password } = v.data;

  const ip = clientIp(await headers());
  const limit = await rateLimit(`pwreset-use-ip:${ip}`, 20, 15 * 60_000);
  if (!limit.allowed) return fail("অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।");

  const row = await findValidResetToken(token);
  if (!row) return fail("রিসেট লিংকটির মেয়াদ শেষ বা আগেই ব্যবহার হয়েছে। নতুন লিংক নিন।");

  const passwordHash = await hashPassword(password);
  const now = new Date();
  // Claim the token atomically so the same link can't be used twice in parallel.
  const claimed = await prisma.passwordResetToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: now } });
  if (claimed.count === 0) return fail("রিসেট লিংকটি আগেই ব্যবহার হয়েছে। নতুন লিংক নিন।");

  await prisma.$transaction([
    prisma.user.update({ where: { id: row.userId }, data: { passwordHash, passwordChangedAt: now, emailVerified: true } }),
    prisma.userSession.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: now } }),
    prisma.passwordResetToken.deleteMany({ where: { userId: row.userId, id: { not: row.id } } }),
  ]);
  // Every old session (including this browser's) is now invalid; send them to log in fresh.
  await destroySession();
  return { ok: true, message: "পাসওয়ার্ড বদলানো হয়েছে। নতুন পাসওয়ার্ড দিয়ে লগইন করুন।" };
}

// ---------------------------------------------------------------------------
// Email confirmation for email/password sign-ups
// ---------------------------------------------------------------------------

/** Resend the confirmation link. Same answer for every email so it can't reveal who has an account. */
export async function resendVerificationAction(input: unknown): Promise<ActionResult> {
  const v = validate(forgotPasswordSchema, input);
  if (!v.success) return v.result;
  const { email } = v.data;

  const ip = clientIp(await headers());
  const [byEmail, byIp] = await Promise.all([
    rateLimit(`verify-resend:${email}`, 3, 15 * 60_000),
    rateLimit(`verify-resend-ip:${ip}`, 10, 15 * 60_000),
  ]);
  const limit = byEmail.allowed ? byIp : byEmail;
  if (!limit.allowed) {
    const mins = Math.ceil(limit.retryAfterSeconds / 60);
    return fail(`অনেকবার চেষ্টা করা হয়েছে। ${localDigits(mins, "bn")} মিনিট পর আবার চেষ্টা করুন।`);
  }

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true, emailVerified: true } });
  if (user && !user.emailVerified) {
    const sent = await sendVerificationEmail(user);
    if (!sent) return fail("ইমেইল পাঠানো যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।");
  }
  return { ok: true, message: "কনফার্মেশন ইমেইল আবার পাঠানো হয়েছে। ইনবক্স আর Spam ফোল্ডার চেক করুন।" };
}

/**
 * Confirm the email and sign the user in. Runs on a button press (not on page load) so that mail scanners
 * that open links automatically can't use up the one-time token.
 */
export async function confirmEmailAction(input: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  const v = validate(verifyTokenSchema, input);
  if (!v.success) return fail("কনফার্মেশন লিংকটি সঠিক নয়।");

  const row = await findValidVerifyToken(v.data.token);
  if (!row) return fail("লিংকটির মেয়াদ শেষ বা আগেই ব্যবহার হয়েছে। নতুন লিংক নিন।");

  const claimed = await prisma.emailVerificationToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
  if (claimed.count === 0) return fail("লিংকটি আগেই ব্যবহার হয়েছে।");

  const user = await prisma.user.update({ where: { id: row.userId }, data: { emailVerified: true } });
  await prisma.emailVerificationToken.deleteMany({ where: { userId: user.id, id: { not: row.id } } });

  let membership = await prisma.membership.findFirst({ where: { userId: user.id, ...LIVE_MEMBERSHIP }, orderBy: { createdAt: "asc" } });
  let joinedTeam = false;
  if (!membership) {
    // Signed up from a team invite: the email is proven now, so join that team.
    const joined = await joinPendingInviteForEmail(user);
    if (joined) {
      joinedTeam = true;
      membership = await prisma.membership.findFirst({ where: { userId: user.id, workspaceId: joined } });
    }
  }
  await createSession(user.id);
  if (!membership) {
    // The invite stopped working (revoked, expired, team full): the welcome screen lets them start a business or wait.
    return {
      ok: true,
      message: "ইমেইল কনফার্ম হয়েছে। ইনভাইটটি আর কাজ করছে না, তবে আপনি নিজের ব্যবসা খুলতে পারেন বা নতুন ইনভাইটের অপেক্ষা করতে পারেন।",
      data: { redirectTo: "/welcome" },
    };
  }
  await setActiveWorkspace(membership.workspaceId);
  const home = await homePathFor(user);
  return {
    ok: true,
    message: joinedTeam ? "ইমেইল কনফার্ম হয়েছে, আপনি টিমে যোগ দিয়েছেন! 🎉" : "ইমেইল কনফার্ম হয়েছে, স্বাগতম! 🎉",
    data: { redirectTo: home },
  };
}

/** Polled by the dashboard so a session whose workspace gets suspended is signed out without waiting for a click. */
export async function sessionStatusAction(): Promise<{ suspended: boolean }> {
  const { suspendedWorkspaceId } = await getSessionState();
  return { suspended: Boolean(suspendedWorkspaceId) };
}
