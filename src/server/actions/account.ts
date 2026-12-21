"use server";

import { quietHoursData } from "@/lib/quiet-hours";
import { quietHoursFields } from "@/lib/validations/settings";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import {
  currentSessionId,
  hashPassword,
  requireUser,
  requireWorkspace,
  revokeOtherSessions,
  verifyPassword,
} from "@/lib/auth";
import { NOTIFICATION_TYPES } from "@/lib/notification-prefs";
import { deleteCloudinaryImageByUrl } from "@/lib/cloudinary";
import { getLang } from "@/lib/i18n-server";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { localDigits } from "@/lib/i18n";
import { emptyToNull, idSchema } from "@/lib/validations/common";
import { avatarSchema, passwordChangeSchema, profileSchema } from "@/lib/validations/account";

export async function updateProfileAction(input: unknown): Promise<ActionResult> {
  const [user, lang] = await Promise.all([requireUser(), getLang()]);
  const bn = lang === "bn";
  const v = validate(profileSchema, input);
  if (!v.success) return v.result;
  await prisma.user.update({ where: { id: user.id }, data: { name: v.data.name } });
  revalidatePath("/", "layout");
  return { ok: true, message: bn ? "প্রোফাইল আপডেট হয়েছে" : "Profile updated" };
}

export async function updateAvatarAction(input: unknown): Promise<ActionResult> {
  const [user, lang] = await Promise.all([requireUser(), getLang()]);
  const bn = lang === "bn";
  const v = validate(avatarSchema, input);
  if (!v.success) return v.result;
  const cleaned = emptyToNull(v.data, ["image"] as const);
  await prisma.user.update({ where: { id: user.id }, data: { image: cleaned.image } });
  if (user.image && user.image !== cleaned.image) {
    await deleteCloudinaryImageByUrl(user.image);
  }
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: cleaned.image
      ? bn
        ? "প্রোফাইল ছবি আপডেট হয়েছে"
        : "Profile photo updated"
      : bn
        ? "প্রোফাইল ছবি সরানো হয়েছে"
        : "Profile photo removed",
  };
}

export async function changePasswordAction(input: unknown): Promise<ActionResult> {
  const [user, lang] = await Promise.all([requireUser(), getLang()]);
  const bn = lang === "bn";
  const v = validate(passwordChangeSchema, input);
  if (!v.success) return v.result;
  // Accounts created with Google have no password yet; they may set one without the current password.
  if (user.passwordHash) {
    const ok = v.data.currentPassword ? await verifyPassword(v.data.currentPassword, user.passwordHash) : false;
    if (!ok) {
      const msg = bn ? "বর্তমান পাসওয়ার্ডটি সঠিক নয়" : "Current password is incorrect";
      return { ok: false, message: msg, fieldErrors: { currentPassword: [msg] } };
    }
  }
  if (v.data.currentPassword && v.data.currentPassword === v.data.newPassword) {
    return fail(bn ? "নতুন পাসওয়ার্ডটি আগের চেয়ে আলাদা হতে হবে" : "New password must be different");
  }
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(v.data.newPassword) } });
  revalidatePath("/dashboard/account");
  return {
    ok: true,
    message: user.passwordHash
      ? bn
        ? "পাসওয়ার্ড পরিবর্তন হয়েছে"
        : "Password changed"
      : bn
        ? "পাসওয়ার্ড সেট করা হয়েছে"
        : "Password set",
  };
}

const myNotificationsSchema = z.object({
  mutedNotifications: z.array(z.enum(NOTIFICATION_TYPES)).max(NOTIFICATION_TYPES.length),
  ...quietHoursFields(),
});

/** The signed-in member's own sound / push choices for the active business (any member, any module). */
export async function updateMyNotificationsAction(input: unknown): Promise<ActionResult> {
  const [{ membership }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const v = validate(myNotificationsSchema, input);
  if (!v.success) return v.result;
  await prisma.membership.update({
    where: { id: membership.id },
    data: { mutedNotifications: [...new Set(v.data.mutedNotifications)], ...quietHoursData(v.data) },
  });
  revalidatePath("/dashboard/account");
  return { ok: true, message: bn ? "নোটিফিকেশন সেটিংস সেভ হয়েছে" : "Notification settings saved" };
}

/** Account → Devices: logs out one other browser/device of the signed-in user. */
export async function revokeSessionAction(idInput: unknown): Promise<ActionResult> {
  const [user, lang] = await Promise.all([requireUser(), getLang()]);
  const bn = lang === "bn";
  const id = idSchema.safeParse(idInput);
  if (!id.success) return fail(bn ? "সঠিক ডিভাইস নয়" : "Invalid device");
  if (id.data === (await currentSessionId())) {
    return fail(bn ? "এই ডিভাইস থেকে বের হতে উপরের মেনুর লগআউট ব্যবহার করুন" : "To sign out here, use Log out in the top menu");
  }
  const done = await prisma.userSession.updateMany({
    where: { id: id.data, userId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  revalidatePath("/dashboard/account");
  revalidatePath("/admin/account");
  if (done.count !== 1) return fail(bn ? "এই ডিভাইস আগেই লগআউট হয়েছে" : "This device was already logged out");
  return { ok: true, message: bn ? "ডিভাইসটি লগআউট করা হয়েছে" : "The device was logged out" };
}

/** Account → Devices: logs out every other browser/device, including logins from before the device list. */
export async function revokeOtherSessionsAction(): Promise<ActionResult> {
  const [user, lang] = await Promise.all([requireUser(), getLang()]);
  const bn = lang === "bn";
  const count = await revokeOtherSessions(user.id);
  revalidatePath("/dashboard/account");
  revalidatePath("/admin/account");
  return {
    ok: true,
    message: bn
      ? count > 0
        ? `অন্য ${localDigits(count, "bn")}টি ডিভাইস লগআউট করা হয়েছে`
        : "অন্য সব ডিভাইস লগআউট করা হয়েছে"
      : count > 0
        ? `Logged out ${count} other device(s)`
        : "Logged out all other devices",
  };
}
