"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma, isUniqueViolation } from "@/lib/prisma";
import { createSession, destroySession, hashPassword, homePathFor, setActiveWorkspace, verifyPassword } from "@/lib/auth";
import { provisionWorkspace } from "@/lib/workspaces";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { localDigits } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";
import { loginSchema, registerSchema } from "@/lib/validations/auth";

export async function loginAction(input: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  const lang = await getLang();
  const bn = lang === "bn";
  const v = validate(loginSchema, input);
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
          bn ? "এই অ্যাকাউন্টের জন্য “Continue with Google” ব্যবহার করুন" : "Use “Continue with Google” for this account",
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

  await createSession(user.id);
  const membership = await prisma.membership.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
  if (membership) await setActiveWorkspace(membership.workspaceId);
  const home = await homePathFor(user);
  if (!home) {
    return fail(
      bn ? "আপনার অ্যাকাউন্ট এখনো কোনো ওয়ার্কস্পেসের সাথে যুক্ত নয়।" : "Your account is not linked to any workspace yet.",
    );
  }
  const firstName = user.name.split(" ")[0];
  return {
    ok: true,
    message: bn ? `স্বাগতম, ${firstName}!` : `Welcome back, ${firstName}!`,
    data: { redirectTo: home },
  };
}

export async function registerAction(input: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  const lang = await getLang();
  const bn = lang === "bn";
  const v = validate(registerSchema, input);
  if (!v.success) return v.result;
  const { name, email, password, businessName } = v.data;

  const limit = await rateLimit(`register-ip:${clientIp(await headers())}`, 5, 60 * 60_000);
  if (!limit.allowed) {
    const mins = Math.ceil(limit.retryAfterSeconds / 60);
    return fail(
      bn
        ? `এই নেটওয়ার্ক থেকে অনেকগুলো অ্যাকাউন্ট খোলা হয়েছে। ${localDigits(mins, lang)} মিনিট পর আবার চেষ্টা করুন।`
        : `Too many sign-ups from this network. Try again in ${mins} min.`,
    );
  }

  try {
    const passwordHash = await hashPassword(password);
    const { userId, workspaceId } = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { name, email, passwordHash } });
      const ws = await provisionWorkspace(tx, { userId: user.id, businessName });
      return { userId: user.id, workspaceId: ws.workspaceId };
    });
    await createSession(userId);
    await setActiveWorkspace(workspaceId);
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        message: bn ? "এই ইমেইলটি আগেই রেজিস্টার করা হয়েছে।" : "That email is already registered.",
        fieldErrors: {
          email: [bn ? "এই ইমেইলে একটি অ্যাকাউন্ট আগেই আছে" : "An account with this email already exists"],
        },
      };
    }
    throw error;
  }
  return {
    ok: true,
    message: bn ? "ওয়ার্কস্পেস তৈরি হয়েছে — স্বাগতম!" : "Workspace created — welcome aboard!",
    data: { redirectTo: "/dashboard" },
  };
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}
