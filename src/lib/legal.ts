import { prisma } from "@/lib/prisma";

export const APP_NAME = "Aialap";

export { LEGAL_OPERATOR } from "@/lib/legal-operator";

/** Support email and phone set by the super admin (Admin → Settings), for the legal pages. */
export async function getLegalContact(): Promise<{ email: string; phone: string | null }> {
  const setting = await prisma.platformBillingSetting
    .findUnique({ where: { id: "default" }, select: { supportEmail: true, supportPhone: true, whatsappNumber: true } })
    .catch(() => null);
  return {
    // Meta and other non-merchants read the policy too, so there is always an address to write to.
    email: setting?.supportEmail?.trim() || "support@aialap.com",
    phone: setting?.supportPhone?.trim() || setting?.whatsappNumber?.trim() || null,
  };
}
