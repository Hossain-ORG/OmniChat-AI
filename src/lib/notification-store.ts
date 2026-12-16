import type { Prisma } from "@prisma/client";
import { isUniqueViolation, prisma } from "@/lib/prisma";
import { allowedModules, isOwnerRole, type MemberAccess, type ModuleKey } from "@/lib/permissions";

/**
 * Stored notifications: the bell dropdown and the Notifications page of every panel. Live toasts and
 * Web Push still go out from src/lib/notifications.ts; this keeps the history and each user's read state.
 */

/** Notifications older than this are removed. */
export const NOTIFICATION_KEEP_DAYS = 90;

export interface NewNotification {
  audience: "WORKSPACE" | "ALL_WORKSPACES" | "ADMIN";
  workspaceId?: string | null;
  /** Only this user sees it. */
  userId?: string | null;
  type: string;
  /** Module a moderator needs to see it; null = any member. */
  module?: ModuleKey | null;
  ownerOnly?: boolean;
  titleBn: string;
  titleEn: string;
  bodyBn?: string | null;
  bodyEn?: string | null;
  /** Page it opens; null = nothing to open. */
  href?: string | null;
  /** One row per subject: a repeat refreshes the row and makes it unread for everyone again. */
  dedupeKey?: string | null;
}

const clip = (s: string | null | undefined, n: number) => (s ? s.replace(/\s+/g, " ").trim().slice(0, n) || null : null);

let lastPrune = 0;

/** Saves a notification. Never throws: a failed save must not break the action that caused it. */
export async function recordNotification(n: NewNotification): Promise<void> {
  const data = {
    audience: n.audience,
    workspaceId: n.workspaceId ?? null,
    userId: n.userId ?? null,
    type: n.type,
    module: n.module ?? null,
    ownerOnly: n.ownerOnly ?? false,
    titleBn: clip(n.titleBn, 160) ?? "",
    titleEn: clip(n.titleEn, 160) ?? "",
    bodyBn: clip(n.bodyBn, 300),
    bodyEn: clip(n.bodyEn, 300),
    href: n.href ?? null,
  };
  try {
    if (n.dedupeKey) {
      const upsert = () =>
        prisma.notification.upsert({
          where: { dedupeKey: n.dedupeKey! },
          create: { ...data, dedupeKey: n.dedupeKey },
          update: { ...data, createdAt: new Date(), reads: { deleteMany: {} } },
        });
      // Two messages of one chat at the same moment: both try to create; the loser updates instead.
      await upsert().catch((err) => (isUniqueViolation(err) ? upsert() : Promise.reject(err)));
    } else {
      await prisma.notification.create({ data });
    }
  } catch (err) {
    console.error("[notification-store] save failed:", err);
  }
  // Old rows go at most once an hour per process.
  if (Date.now() - lastPrune > 3_600_000) {
    lastPrune = Date.now();
    void prisma.notification
      .deleteMany({ where: { createdAt: { lt: new Date(Date.now() - NOTIFICATION_KEEP_DAYS * 86_400_000) } } })
      .catch(() => undefined);
  }
}

/** Who is looking: a member of a business, or a super admin. */
export type NotificationViewer =
  | { kind: "member"; userId: string; workspaceId: string; access: MemberAccess; since?: Date | null }
  | { kind: "admin"; userId: string };

/** What this viewer may see: their business's rows their modules allow, broadcasts, and rows meant for them. */
export function visibleWhere(v: NotificationViewer): Prisma.NotificationWhereInput {
  if (v.kind === "admin") return { audience: "ADMIN" };
  const and: Prisma.NotificationWhereInput[] = [
    {
      OR: [
        { audience: "WORKSPACE", workspaceId: v.workspaceId },
        // Announcements from before the member joined are old news.
        { audience: "ALL_WORKSPACES", ...(v.since ? { createdAt: { gte: v.since } } : {}) },
      ],
    },
    { OR: [{ module: null }, { module: { in: allowedModules(v.access) } }] },
    { OR: [{ userId: null }, { userId: v.userId }] },
  ];
  if (!isOwnerRole(v.access.role)) and.push({ ownerOnly: false });
  return { AND: and };
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string | null;
  href: string | null;
  unread: boolean;
  createdAt: string;
}

export async function listNotifications(
  v: NotificationViewer,
  opts: { offset?: number; limit: number; unreadOnly?: boolean; type?: string | null; bn: boolean },
): Promise<{ items: NotificationItem[]; total: number }> {
  const where: Prisma.NotificationWhereInput = {
    AND: [
      visibleWhere(v),
      ...(opts.unreadOnly ? [{ reads: { none: { userId: v.userId } } }] : []),
      ...(opts.type ? [{ type: opts.type }] : []),
    ],
  };
  const [rows, total] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: opts.offset ?? 0,
      take: opts.limit,
      select: {
        id: true,
        type: true,
        titleBn: true,
        titleEn: true,
        bodyBn: true,
        bodyEn: true,
        href: true,
        createdAt: true,
        reads: { where: { userId: v.userId }, select: { userId: true } },
      },
    }),
    prisma.notification.count({ where }),
  ]);
  return {
    total,
    items: rows.map((r) => ({
      id: r.id,
      type: r.type,
      title: opts.bn ? r.titleBn : r.titleEn,
      body: (opts.bn ? r.bodyBn : r.bodyEn) ?? (opts.bn ? r.bodyEn : r.bodyBn),
      href: r.href,
      unread: r.reads.length === 0,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function countUnread(v: NotificationViewer): Promise<number> {
  return prisma.notification.count({ where: { AND: [visibleWhere(v), { reads: { none: { userId: v.userId } } }] } });
}

/** Marks one notification (if this viewer may see it) or all of them as read. Returns the new unread count. */
export async function markNotificationsRead(v: NotificationViewer, id?: string | null): Promise<number> {
  const unread = await prisma.notification.findMany({
    where: { AND: [visibleWhere(v), { reads: { none: { userId: v.userId } } }, ...(id ? [{ id }] : [])] },
    select: { id: true },
    take: 5000,
  });
  if (unread.length > 0) {
    await prisma.notificationRead.createMany({
      data: unread.map((n) => ({ notificationId: n.id, userId: v.userId })),
      skipDuplicates: true,
    });
  }
  return countUnread(v);
}
