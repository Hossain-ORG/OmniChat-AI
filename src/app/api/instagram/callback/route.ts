import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";
import { canEditModule } from "@/lib/permissions";
import { consumeMetaOAuthState, getCurrentUser, setPendingInstagram } from "@/lib/auth";
import { exchangeInstagramCodeForAccount } from "@/lib/meta";
import { prisma } from "@/lib/prisma";
import { pageBonusRisk } from "@/lib/free-credits";
import { connectInstagramAccount, instagramConnectedElsewhere } from "@/lib/instagram-connect";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const callbackQuerySchema = z.union([
  z.object({ code: z.string().min(1), state: z.string().min(1) }),
  z.object({ error: z.string().min(1), error_description: z.string().optional(), state: z.string().optional() }),
]);

function toChannels(params: Record<string, string>) {
  const url = new URL("/dashboard/channels", env.appUrl);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return NextResponse.redirect(url);
}

/**
 * Handles Instagram OAuth callback:
 * exchanges code -> long-lived Instagram token -> fetches account profile ->
 * connects/updates the INSTAGRAM channel in the active workspace.
 */
export async function GET(req: NextRequest) {
  const parsed = callbackQuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return toChannels({ error: "instagram_failed" });
  if ("error" in parsed.data) {
    return toChannels({ error: parsed.data.error === "access_denied" ? "instagram_cancelled" : "instagram_failed" });
  }

  const stateData = await consumeMetaOAuthState(parsed.data.state);
  if (!stateData) return toChannels({ error: "meta_state_mismatch" });

  const user = await getCurrentUser();
  if (!user || user.id !== stateData.userId) {
    return NextResponse.redirect(new URL("/login", env.appUrl));
  }

  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: user.id, workspaceId: stateData.workspaceId } },
    select: { workspaceId: true, role: true, permissions: true },
  });
  if (!membership) return toChannels({ error: "no_workspace" });
  if (!canEditModule(membership, "channels")) {
    return NextResponse.redirect(new URL("/dashboard/no-access?m=channels", env.appUrl));
  }

  try {
    const account = await exchangeInstagramCodeForAccount(parsed.data.code);
    const ig = { id: account.id, username: account.username ?? null, accessToken: account.accessToken };

    if (await instagramConnectedElsewhere(stateData.workspaceId, ig.id)) return toChannels({ error: "instagram_already_connected" });
    // Free credits would be cut: stop and ask on the Channels page first (confirmInstagramConnectAction).
    const risk = await pageBonusRisk(stateData.workspaceId, [{ type: "INSTAGRAM", externalId: ig.id }]);
    if (risk > 0) {
      await setPendingInstagram({ workspaceId: stateData.workspaceId, userId: user.id, account: ig });
      return toChannels({ ig_confirm: "1" });
    }

    const result = await connectInstagramAccount(stateData.workspaceId, ig);
    if (!result.ok) return toChannels({ error: "instagram_already_connected" });
    return toChannels({ connected: "1" });
  } catch (error) {
    console.error("[instagram-oauth] Callback failed:", error);
    return toChannels({ error: "instagram_failed" });
  }
}
