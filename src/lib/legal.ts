import { prisma } from "@/lib/prisma";

export const APP_NAME = "Aialap";

/** Contact email shown on the legal pages: the support email set by the super admin (Admin → Settings). */
export async function getLegalContactEmail(): Promise<string | null> {
  const setting = await prisma.platformBillingSetting.findUnique({ where: { id: "default" }, select: { supportEmail: true } }).catch(() => null);
  return setting?.supportEmail?.trim() || null;
}
