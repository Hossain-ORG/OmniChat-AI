import { NextResponse, type NextRequest } from "next/server";
import { LIVE_MEMBERSHIP, getCurrentUser, isSuperAdmin } from "@/lib/auth";
import { getPusher } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { parseChannel } from "@/lib/realtime-channels";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Pusher private-channel authorization. pusher-js POSTs `socket_id` + `channel_name`
 * (form-encoded) here before subscribing; we sign only channels the user may read.
 */
export async function POST(req: NextRequest) {
  const pusher = getPusher();
  if (!pusher) return NextResponse.json({ error: "Realtime is not configured" }, { status: 503 });

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let socketId = "";
  let channelName = "";
  try {
    const form = await req.formData();
    socketId = String(form.get("socket_id") ?? "");
    channelName = String(form.get("channel_name") ?? "");
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  if (!/^\d+\.\d+$/.test(socketId) || !channelName) {
    return NextResponse.json({ error: "Invalid socket or channel" }, { status: 400 });
  }

  const rule = parseChannel(channelName);
  let allowed = false;
  switch (rule.kind) {
    case "admin":
      allowed = isSuperAdmin(user);
      break;
    case "announcements":
      allowed = isSuperAdmin(user) || (await prisma.membership.count({ where: { userId: user.id, ...LIVE_MEMBERSHIP } })) > 0;
      break;
    case "workspace":
      allowed =
        (await prisma.membership.count({ where: { userId: user.id, workspaceId: rule.workspaceId, ...LIVE_MEMBERSHIP } })) > 0;
      break;
    default:
      allowed = false;
  }
  if (!allowed) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  return NextResponse.json(pusher.authorizeChannel(socketId, channelName));
}
