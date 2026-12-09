"use server";

import { redirect } from "next/navigation";
import { prisma, isUniqueViolation } from "@/lib/prisma";
import { createSession, destroySession, hashPassword, homePathFor, setActiveWorkspace, verifyPassword } from "@/lib/auth";
import { provisionWorkspace } from "@/lib/workspaces";
import { rateLimit } from "@/lib/rate-limit";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { loginSchema, registerSchema } from "@/lib/validations/auth";

export async function loginAction(input: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  const v = validate(loginSchema, input);
  if (!v.success) return v.result;
  const { email, password } = v.data;

  const limit = rateLimit(`login:${email}`, 8, 10 * 60_000);
  if (!limit.allowed) return fail(`Too many attempts. Try again in ${Math.ceil(limit.retryAfterSeconds / 60)} min.`);

  const user = await prisma.user.findUnique({ where: { email } });
  if (user && !user.passwordHash) {
    return { ok: false, message: "This account uses Google sign-in.", fieldErrors: { password: ["Use “Continue with Google” for this account"] } };
  }
  if (!user?.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
    return { ok: false, message: "Invalid email or password.", fieldErrors: { password: ["Invalid email or password"] } };
  }

  await createSession(user.id);
  const membership = await prisma.membership.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
  if (membership) await setActiveWorkspace(membership.workspaceId);
  const home = await homePathFor(user);
  if (!home) return fail("Your account is not linked to any workspace yet.");
  return { ok: true, message: `Welcome back, ${user.name.split(" ")[0]}!`, data: { redirectTo: home } };
}

export async function registerAction(input: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  const v = validate(registerSchema, input);
  if (!v.success) return v.result;
  const { name, email, password, businessName } = v.data;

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
      return { ok: false, message: "That email is already registered.", fieldErrors: { email: ["An account with this email already exists"] } };
    }
    throw error;
  }
  return { ok: true, message: "Workspace created — welcome aboard!", data: { redirectTo: "/dashboard" } };
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}
