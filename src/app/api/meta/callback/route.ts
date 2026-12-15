import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";
import { canEditModule } from "@/lib/permissions";
import { consumeMetaOAuthState, getCurrentUser, setMetaPickPages } from "@/lib/auth";
import { exchangeMetaCodeForLongLivedToken, fetchMetaManagedPages } from "@/lib/meta";
import { prisma } from "@/lib/prisma";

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
 * Handles Facebook OAuth callback:
 * exchanges code -> 60-day long-lived token -> fetches managed Pages + Instagram accounts ->
 * stores them briefly on the server so the merchant can choose which Page(s) to connect.
 */
export async function GET(req: NextRequest) {
  const parsed = callbackQuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return toChannels({ error: "meta_invalid_response" });
  if ("error" in parsed.data) {
    return toChannels({ error: parsed.data.error === "access_denied" ? "meta_cancelled" : "meta_failed" });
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
    const longToken = await exchangeMetaCodeForLongLivedToken(parsed.data.code);
    const pages = await fetchMetaManagedPages(longToken);
    if (pages.length === 0) {
      return toChannels({ error: "meta_no_pages" });
    }

    // Picture URLs are long signed CDN links; the picker loads them from the Page id instead, which
    // keeps the cookie small enough to hold many Pages.
    const stored = await setMetaPickPages(
      pages.map((p) => ({
        ...p,
        pictureUrl: null,
        instagram: p.instagram ? { ...p.instagram, profilePictureUrl: null } : null,
      })),
    );
    if (!stored) return toChannels({ error: "meta_too_many_pages" });
    return toChannels({ pick: "1" });
  } catch (error) {
    console.error("[meta-oauth] Callback failed:", error);
    return toChannels({ error: "meta_failed" });
  }
}
