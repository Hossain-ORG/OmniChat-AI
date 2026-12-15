import { NextResponse } from "next/server";
import { getApiMember } from "@/lib/auth";
import { hasModule } from "@/lib/permissions";
import { fetchChannelPosts } from "@/lib/meta";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Returns recent Facebook & Instagram posts from connected channels so merchants can pick a post from a dropdown. */
export async function GET() {
  const member = await getApiMember();
  if (!member) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // The post picker is used by comments, creator resources and product/service post links.
  if (!(["comments", "creator", "products", "services"] as const).some((m) => hasModule(member.access, m))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { workspaceId } = member;

  const channels = await prisma.channel.findMany({
    where: {
      workspaceId,
      type: { in: ["MESSENGER", "INSTAGRAM"] },
      isActive: true,
      externalId: { not: null },
      accessToken: { not: null },
    },
    select: {
      type: true,
      name: true,
      externalId: true,
      accessToken: true,
    },
  });

  if (channels.length === 0) {
    return NextResponse.json({ posts: [], hasConnectedMeta: false });
  }

  const batches = await Promise.all(
    channels.map((ch) =>
      fetchChannelPosts({
        channelType: ch.type as "MESSENGER" | "INSTAGRAM",
        channelName: ch.name,
        pageId: ch.externalId!,
        accessToken: ch.accessToken!,
        limit: 25,
      }),
    ),
  );

  const seen = new Set<string>();
  const posts = batches
    .flat()
    .filter((p) => {
      if (seen.has(p.permalink)) return false;
      seen.add(p.permalink);
      return true;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return NextResponse.json({ posts, hasConnectedMeta: true });
}
