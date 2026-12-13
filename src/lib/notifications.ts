import Pusher from "pusher";
import * as webpush from "web-push";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

let pusherClient: Pusher | null = null;
function getPusher(): Pusher | null {
  if (!env.pusherEnabled) return null;
  if (!pusherClient) {
    pusherClient = new Pusher({
      appId: env.pusherAppId!,
      key: env.pusherKey!,
      secret: env.pusherSecret!,
      cluster: env.pusherCluster!,
      useTLS: true,
    });
  }
  return pusherClient;
}

let vapidConfigured = false;
function ensureWebPush(): boolean {
  if (!env.webPushEnabled) return false;
  if (!vapidConfigured) {
    webpush.setVapidDetails(env.vapidSubject, env.vapidPublicKey!, env.vapidPrivateKey!);
    vapidConfigured = true;
  }
  return true;
}

export interface HumanAttentionNotificationInput {
  workspaceId: string;
  conversationId: string;
  customerName: string;
  preview: string;
  eventKey: string;
  isHandoff: boolean;
}

/**
 * Dispatches real-time Pusher socket alerts and background Web Push system notifications
 * whenever a customer messages during human takeover or the AI hands off to a human.
 */
export async function sendHumanAttentionNotifications(input: HumanAttentionNotificationInput): Promise<void> {
  const title = input.isHandoff
    ? `AI হ্যান্ডঅফ: ${input.customerName}`
    : `নতুন মেসেজ (হিউম্যান): ${input.customerName}`;
  const body = input.preview.trim().slice(0, 140) || "কাস্টমারের নতুন মেসেজ এসেছে";

  const tasks: Promise<unknown>[] = [];

  const pusher = getPusher();
  if (pusher) {
    tasks.push(
      pusher
        .trigger(`workspace-${input.workspaceId}`, "human-alert", {
          id: input.conversationId,
          customerName: input.customerName,
          preview: body,
          eventKey: input.eventKey,
          isHandoff: input.isHandoff,
          createdAt: new Date().toISOString(),
        })
        .catch((err) => console.error("[notifications] Pusher trigger failed:", err)),
    );
  }

  if (ensureWebPush()) {
    tasks.push(
      (async () => {
        const subs = await prisma.pushSubscription.findMany({
          where: { workspaceId: input.workspaceId },
          select: { id: true, endpoint: true, p256dh: true, auth: true },
        });
        if (subs.length === 0) return;

        const payload = JSON.stringify({
          title,
          body,
          tag: `human-${input.conversationId}`,
          url: `/dashboard/inbox?c=${input.conversationId}`,
        });

        await Promise.all(
          subs.map(async (sub) => {
            try {
              await webpush.sendNotification(
                { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
                payload,
              );
            } catch (err: unknown) {
              const statusCode = (err as { statusCode?: number })?.statusCode;
              if (statusCode === 404 || statusCode === 410) {
                await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
              } else {
                console.error("[notifications] Web Push failed:", err);
              }
            }
          }),
        );
      })(),
    );
  }

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }
}

export async function sendAdminAlertNotification(input: {
  type: "topup" | "support";
}): Promise<void> {
  const pusher = getPusher();
  if (!pusher) return;
  try {
    await pusher.trigger("admin-alerts", "alert", {
      type: input.type,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[notifications] Pusher admin-alerts trigger failed:", err);
  }
}

export async function sendAiOrderCreatedNotification(input: {
  workspaceId: string;
  orderCode: string;
  customerName: string;
}): Promise<void> {
  const pusher = getPusher();
  if (!pusher) return;
  try {
    await pusher.trigger(`workspace-${input.workspaceId}`, "ai-order", {
      orderCode: input.orderCode,
      customerName: input.customerName,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[notifications] Pusher ai-order trigger failed:", err);
  }
}

export async function sendAiBookingCreatedNotification(input: {
  workspaceId: string;
  bookingCode: string;
  customerName: string;
  serviceTitle: string;
}): Promise<void> {
  const pusher = getPusher();
  if (!pusher) return;
  try {
    await pusher.trigger(`workspace-${input.workspaceId}`, "ai-booking", {
      bookingCode: input.bookingCode,
      customerName: input.customerName,
      serviceTitle: input.serviceTitle,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[notifications] Pusher ai-booking trigger failed:", err);
  }
}

export async function sendWorkspaceTopupReviewedNotification(input: {
  workspaceId: string;
  requestId: string;
  decision: "APPROVED" | "REJECTED";
  credits: number;
  amountBdt: number;
  packageName: string;
  adminNote?: string | null;
}): Promise<void> {
  const pusher = getPusher();
  if (!pusher) return;
  try {
    await pusher.trigger(`workspace-${input.workspaceId}`, "topup-reviewed", {
      requestId: input.requestId,
      decision: input.decision,
      credits: input.credits,
      amountBdt: input.amountBdt,
      packageName: input.packageName,
      adminNote: input.adminNote ?? null,
      reviewedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[notifications] Pusher topup-reviewed trigger failed:", err);
  }
}

export async function sendWorkspaceCommentNotification(workspaceId: string): Promise<void> {
  const pusher = getPusher();
  if (!pusher) return;
  try {
    await pusher.trigger(`workspace-${workspaceId}`, "comment-unreplied", {
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[notifications] Pusher comment-unreplied trigger failed:", err);
  }
}

/**
 * Dispatches background Web Push system notification to a merchant's subscribed devices
 * when the Super Admin replies in Support Chat (works even if the browser tab is closed).
 */
export async function sendSupportReplyPushNotification(params: {
  workspaceId: string;
  preview: string;
}): Promise<void> {
  const tasks: Promise<unknown>[] = [];

  const pusher = getPusher();
  if (pusher) {
    tasks.push(
      pusher
        .trigger(`workspace-${params.workspaceId}`, "support-reply", {
          preview: params.preview.trim().slice(0, 140),
          createdAt: new Date().toISOString(),
        })
        .catch((err) => console.error("[notifications] Pusher support-reply trigger failed:", err)),
    );
  }

  if (ensureWebPush()) {
    tasks.push(
      (async () => {
        const subs = await prisma.pushSubscription.findMany({
          where: { workspaceId: params.workspaceId },
          select: { id: true, endpoint: true, p256dh: true, auth: true },
        });
        if (subs.length === 0) return;

        const payload = JSON.stringify({
          title: "সুপার অ্যাডমিন থেকে নতুন মেসেজ",
          body: params.preview.trim().slice(0, 140) || "সাপোর্ট চ্যাটে নতুন উত্তর এসেছে",
          tag: `support-${params.workspaceId}`,
          url: "/dashboard",
        });

        await Promise.all(
          subs.map(async (sub) => {
            try {
              await webpush.sendNotification(
                { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
                payload,
              );
            } catch (err) {
              const status = (err as { statusCode?: number })?.statusCode;
              if (status === 404 || status === 410) {
                await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
              }
            }
          }),
        );
      })(),
    );
  }

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }
}

/**
 * Broadcasts real-time Pusher + Web Push notifications to all workspaces
 * when the Super Admin publishes a new platform announcement.
 */
export async function sendAnnouncementNotifications(input: {
  id: string;
  title: string;
  description: string;
  category: string;
}): Promise<void> {
  const body = input.description.replace(/\s+/g, " ").trim().slice(0, 140) || "নতুন প্ল্যাটফর্ম ঘোষণা";
  const tasks: Promise<unknown>[] = [];

  const pusher = getPusher();
  if (pusher) {
    tasks.push(
      pusher
        .trigger("platform-announcements", "announcement", {
          id: input.id,
          title: input.title,
          preview: body,
          category: input.category,
          createdAt: new Date().toISOString(),
        })
        .catch((err) => console.error("[notifications] Pusher announcement trigger failed:", err)),
    );
  }

  if (ensureWebPush()) {
    tasks.push(
      (async () => {
        const subs = await prisma.pushSubscription.findMany({
          select: { id: true, endpoint: true, p256dh: true, auth: true },
        });
        if (subs.length === 0) return;

        const payload = JSON.stringify({
          title: `নতুন ঘোষণা: ${input.title}`,
          body,
          tag: `announcement-${input.id}`,
          url: "/dashboard/announcements",
        });

        await Promise.all(
          subs.map(async (sub) => {
            try {
              await webpush.sendNotification(
                { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
                payload,
              );
            } catch (err) {
              const status = (err as { statusCode?: number })?.statusCode;
              if (status === 404 || status === 410) {
                await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
              }
            }
          }),
        );
      })(),
    );
  }

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }
}

/**
 * Broadcasts a platform-wide announcement via Pusher and Web Push to all subscribed merchant workspaces.
 */
export async function sendAnnouncementNotification(input: {
  id: string;
  title: string;
  description: string;
  category: string;
}): Promise<void> {
  const tasks: Promise<unknown>[] = [];
  const preview = input.description.replace(/\s+/g, " ").trim().slice(0, 140);

  const pusher = getPusher();
  if (pusher) {
    tasks.push(
      pusher
        .trigger("platform-announcements", "new-announcement", {
          id: input.id,
          title: input.title,
          category: input.category,
          preview,
          createdAt: new Date().toISOString(),
        })
        .catch((err) => console.error("[notifications] Pusher announcement trigger failed:", err)),
    );
  }

  if (ensureWebPush()) {
    tasks.push(
      (async () => {
        const subs = await prisma.pushSubscription.findMany({
          select: { id: true, endpoint: true, p256dh: true, auth: true },
        });
        if (subs.length === 0) return;

        const payload = JSON.stringify({
          title: `নতুন অ্যানাউন্সমেন্ট: ${input.title}`,
          body: preview || "অ্যাডমিন থেকে নতুন আপডেট এসেছে",
          tag: `announcement-${input.id}`,
          url: "/dashboard/announcements",
        });

        await Promise.all(
          subs.map(async (sub) => {
            try {
              await webpush.sendNotification(
                { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
                payload,
              );
            } catch (err) {
              const status = (err as { statusCode?: number })?.statusCode;
              if (status === 404 || status === 410) {
                await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
              }
            }
          }),
        );
      })(),
    );
  }

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }
}
