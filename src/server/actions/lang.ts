"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { LANG_COOKIE, isLang } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function setLanguageAction(lang: unknown): Promise<void> {
  if (!isLang(lang)) return;
  (await cookies()).set(LANG_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  // Signed in: remember it on the account too, so emails and push notifications use it.
  const user = await getCurrentUser().catch(() => null);
  if (user && user.uiLanguage !== lang) {
    await prisma.user.update({ where: { id: user.id }, data: { uiLanguage: lang } }).catch(() => undefined);
  }
  revalidatePath("/", "layout");
}
