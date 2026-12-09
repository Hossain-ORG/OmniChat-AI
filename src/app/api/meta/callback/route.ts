import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";
import { consumeMetaOAuthState, getCurrentUser } from "@/lib/auth";
import {
  exchangeMetaCodeForLongLivedToken,
  fetchMetaManagedPages,
  subscribePageToApp,
} from "@/lib/meta";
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
 * saves Channel rows -> subscribes each Page to webhook fields automatically.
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
    select: { workspaceId: true },
  });
  if (!membership) return toChannels({ error: "no_workspace" });

  try {
    const longToken = await exchangeMetaCodeForLongLivedToken(parsed.data.code);
    const pages = await fetchMetaManagedPages(longToken);
    if (pages.length === 0) {
      return toChannels({ error: "meta_no_pages" });
    }

    let connectedCount = 0;

    for (const page of pages) {
      // Connect or refresh Facebook Page (Messenger)
      const existingPage = await prisma.channel.findUnique({
        where: { type_externalId: { type: "MESSENGER", externalId: page.id } },
      });
      if (!existingPage) {
        await prisma.channel.create({
          data: {
            workspaceId: membership.workspaceId,
            type: "MESSENGER",
            name: page.name,
            externalId: page.id,
            accessToken: page.accessToken,
            isActive: true,
          },
        });
        connectedCount++;
        await subscribePageToApp(page.id, page.accessToken);
      } else if (existingPage.workspaceId === membership.workspaceId) {
        await prisma.channel.update({
          where: { id: existingPage.id },
          data: { name: page.name, accessToken: page.accessToken, isActive: true },
        });
        connectedCount++;
        await subscribePageToApp(page.id, page.accessToken);
      }

      // Connect or refresh linked Instagram Business Account (if present)
      if (page.instagram) {
        const igName = page.instagram.username ? `@${page.instagram.username}` : `${page.name} (Instagram)`;
        const existingIg = await prisma.channel.findUnique({
          where: { type_externalId: { type: "INSTAGRAM", externalId: page.instagram.id } },
        });
        if (!existingIg) {
          await prisma.channel.create({
            data: {
              workspaceId: membership.workspaceId,
              type: "INSTAGRAM",
              name: igName,
              externalId: page.instagram.id,
              accessToken: page.accessToken,
              isActive: true,
            },
          });
          connectedCount++;
        } else if (existingIg.workspaceId === membership.workspaceId) {
          await prisma.channel.update({
            where: { id: existingIg.id },
            data: { name: igName, accessToken: page.accessToken, isActive: true },
          });
          connectedCount++;
        }
      }
    }

    return toChannels({ connected: String(connectedCount) });
  } catch (error) {
    console.error("[meta-oauth] Callback failed:", error);
    return toChannels({ error: "meta_failed" });
  }
}
