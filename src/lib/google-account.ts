import { getLang } from "@/lib/i18n-server";
import type { User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { provisionWorkspace } from "@/lib/workspaces";
import type { GoogleUserInfo } from "@/lib/validations/auth";

export class GoogleSignInError extends Error {
  constructor(public readonly code: "email_unverified") {
    super(code);
  }
}

/**
 * Find or create the user for a Google profile:
 *  1. existing user linked by Google `sub`
 *  2. existing user with the same verified email → link Google to it
 *  3. brand new user → create User + default Workspace + OWNER membership + free credits
 */
export async function signInWithGoogleProfile(
  profile: GoogleUserInfo,
  opts: { inviteEmail?: string | null } = {},
): Promise<{ user: User; isNew: boolean }> {
  if (!profile.email_verified) throw new GoogleSignInError("email_unverified");
  const email = profile.email.trim().toLowerCase();

  const linked = await prisma.user.findUnique({ where: { googleId: profile.sub } });
  if (linked) {
    const user = await prisma.user.update({
      where: { id: linked.id },
      data: { image: profile.picture ?? linked.image },
    });
    return { user, isNew: false };
  }

  const byEmail = await prisma.user.findUnique({ where: { email } });
  if (byEmail) {
    const user = await prisma.user.update({
      where: { id: byEmail.id },
      // Google has verified this address, which also confirms an unconfirmed email sign-up.
      data: { googleId: profile.sub, image: byEmail.image ?? profile.picture ?? null, emailVerified: true },
    });
    return { user, isNew: false };
  }

  const name = profile.name?.trim() || email.split("@")[0];
  const firstName = profile.given_name?.trim() || name.split(" ")[0];
  const uiLanguage = await getLang();
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: { email, name, googleId: profile.sub, image: profile.picture ?? null, emailVerified: true, uiLanguage },
    });
    // Signing up from a team invite for this email: no own workspace and no free credits.
    if (opts.inviteEmail?.trim().toLowerCase() !== email) {
      await provisionWorkspace(tx, { userId: created.id, email, businessName: `${firstName}'s Store` });
    }
    return created;
  });
  return { user, isNew: true };
}
