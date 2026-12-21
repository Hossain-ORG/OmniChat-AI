import { currentSessionId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { describeUserAgent } from "@/lib/user-agent";
import type { DeviceRow } from "@/components/merchant/devices-list";

/** Account → Devices: this user's logins active in the last 30 days, this browser first. */
export async function loadDevices(userId: string): Promise<DeviceRow[]> {
  const [sessions, sid] = await Promise.all([
    prisma.userSession.findMany({
      where: { userId, revokedAt: null, lastSeenAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60_000) } },
      orderBy: { lastSeenAt: "desc" },
      take: 50,
    }),
    currentSessionId(),
  ]);
  return sessions
    .map((x) => ({
      id: x.id,
      ...describeUserAgent(x.userAgent),
      ip: x.ip,
      createdAt: x.createdAt.toISOString(),
      lastSeenAt: x.lastSeenAt.toISOString(),
      current: x.id === sid,
    }))
    .sort((p, q) => Number(q.current) - Number(p.current));
}
