"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireUser, verifyPassword } from "@/lib/auth";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { passwordChangeSchema, profileSchema } from "@/lib/validations/account";

export async function updateProfileAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const v = validate(profileSchema, input);
  if (!v.success) return v.result;
  await prisma.user.update({ where: { id: user.id }, data: { name: v.data.name } });
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile updated" };
}

export async function changePasswordAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const v = validate(passwordChangeSchema, input);
  if (!v.success) return v.result;
  // Accounts created with Google have no password yet; they may set one without the current password.
  if (user.passwordHash) {
    const ok = v.data.currentPassword ? await verifyPassword(v.data.currentPassword, user.passwordHash) : false;
    if (!ok) return { ok: false, message: "Current password is incorrect", fieldErrors: { currentPassword: ["Current password is incorrect"] } };
  }
  if (v.data.currentPassword && v.data.currentPassword === v.data.newPassword) return fail("New password must be different");
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(v.data.newPassword) } });
  return { ok: true, message: user.passwordHash ? "Password changed" : "Password set" };
}
