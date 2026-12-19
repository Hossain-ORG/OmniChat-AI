import { prisma } from "@/lib/prisma";

export const APP_NAME = "Aialap";

import { LEGAL_OPERATOR } from "@/lib/legal-operator";

export { LEGAL_OPERATOR };

/** Business email, and the support phone set by the super admin (Admin → Settings), for the legal pages. */
export async function getLegalContact(): Promise<{ email: string; phone: string | null }> {
  const setting = await prisma.platformBillingSetting
    .findUnique({ where: { id: "default" }, select: { supportPhone: true, whatsappNumber: true } })
    .catch(() => null);
  return {
    // Always the business domain address, never a personal inbox: it matches the business verification.
    email: LEGAL_OPERATOR.email,
    phone: setting?.supportPhone?.trim() || setting?.whatsappNumber?.trim() || null,
  };
}
