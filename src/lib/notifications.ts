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
