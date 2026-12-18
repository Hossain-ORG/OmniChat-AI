import { prisma } from "@/lib/prisma";

export const APP_NAME = "Aialap";

/** Contact email shown on the legal pages: the support email set by the super admin (Admin → Settings). */
export async function getLegalContactEmail(): Promise<string> {
  const setting = await prisma.platformBillingSetting.findUnique({ where: { id: "default" }, select: { supportEmail: true } }).catch(() => null);
  // Meta and other non-merchants read the policy too, so there is always an address to write to.
  return setting?.supportEmail?.trim() || "support@aialap.com";
}
