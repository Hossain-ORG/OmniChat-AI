import Pusher from "pusher";
import * as webpush from "web-push";
import type { Prisma } from "@prisma/client";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { ADMIN_ALERTS_CHANNEL, ANNOUNCEMENTS_CHANNEL, workspaceChannel } from "@/lib/realtime-channels";
import { isNotificationMuted, type NotificationType } from "@/lib/notification-prefs";
import { canReceiveNotification } from "@/lib/permissions";

let pusherClient: Pusher | null = null;
/** Server-side Pusher client, or null when Pusher is not configured. */
export function getPusher(): Pusher | null {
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

async function triggerPusher(channel: string, event: string, data: Record<string, unknown>): Promise<void> {
  const pusher = getPusher();
  if (!pusher) return;
  try {
    await pusher.trigger(channel, event, data);
  } catch (err) {
    console.error(`[notifications] Pusher ${event} trigger failed:`, err);
  }
}

interface WebPushPayload {
  title: string;
  body: string;
  tag: string;
  url: string;
}

/**
 * Sends a Web Push to every matching subscription and prunes endpoints the browser has revoked.
 * Skips members who lack the module for this type, or who silenced it in their notification settings.
 */
async function sendWebPush(where: Prisma.PushSubscriptionWhereInput, payload: WebPushPayload, type: NotificationType): Promise<void> {
  if (!ensureWebPush()) return;
  try {
    const all = await prisma.pushSubscription.findMany({
      where,
      select: { id: true, endpoint: true, p256dh: true, auth: true, userId: true, workspaceId: true },
    });
    if (all.length === 0) return;
    // Each member decides for themselves: skip members without the module, or who silenced this type.
    const members = await prisma.membership.findMany({
      where: { OR: all.map((s) => ({ userId: s.userId, workspaceId: s.workspaceId })) },
      select: { userId: true, workspaceId: true, role: true, permissions: true, mutedNotifications: true },
    });
    const byKey = new Map(members.map((m) => [`${m.userId}:${m.workspaceId}`, m]));
    const subs = all.filter((s) => {
      const m = byKey.get(`${s.userId}:${s.workspaceId}`);
      return m && canReceiveNotification(m, type) && !isNotificationMuted(m.mutedNotifications, type);
    });
    if (subs.length === 0) return;
    const json = JSON.stringify(payload);

    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, json);
        } catch (err) {
          const statusCode = (err as { statusCode?: number })?.statusCode;
          if (statusCode === 404 || statusCode === 410) {
            await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
          } else {
            console.error("[notifications] Web Push failed:", err);
          }
        }
      }),
    );
  } catch (err) {
    console.error("[notifications] Web Push dispatch failed:", err);
  }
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

  await Promise.allSettled([
    triggerPusher(workspaceChannel(input.workspaceId), "human-alert", {
      id: input.conversationId,
      customerName: input.customerName,
      preview: body,
      eventKey: input.eventKey,
      isHandoff: input.isHandoff,
      createdAt: new Date().toISOString(),
    }),
    sendWebPush(
      { workspaceId: input.workspaceId },
      { title, body, tag: `human-${input.conversationId}`, url: `/dashboard/inbox?c=${input.conversationId}` },
      "human",
    ),
  ]);
}

export async function sendAdminAlertNotification(input: { type: "topup" | "support" }): Promise<void> {
  await triggerPusher(ADMIN_ALERTS_CHANNEL, "alert", {
    type: input.type,
    createdAt: new Date().toISOString(),
  });
}

/** A key in the AI key pool hit its limit or was rejected (src/lib/ai-keys.ts); shown as a toast to the Super Admin. */
/** A paid item (domain, hosting...) is due for renewal soon (src/lib/finance.ts). */
export async function sendAdminRenewalAlert(input: { titleBn: string; titleEn: string; detail?: string; detailEn?: string; id: string }): Promise<void> {
  await triggerPusher(ADMIN_ALERTS_CHANNEL, "renewal", {
    ...input,
    createdAt: new Date().toISOString(),
  });
}

export async function sendAdminAiKeyAlert(input: { titleBn: string; titleEn: string; detail?: string; detailBn?: string }): Promise<void> {
  await triggerPusher(ADMIN_ALERTS_CHANNEL, "ai-key", {
    ...input,
    createdAt: new Date().toISOString(),
  });
}

export async function sendAiOrderCreatedNotification(input: {
  workspaceId: string;
  orderCode: string;
  customerName: string;
}): Promise<void> {
  await Promise.allSettled([
    triggerPusher(workspaceChannel(input.workspaceId), "ai-order", {
      orderCode: input.orderCode,
      customerName: input.customerName,
      createdAt: new Date().toISOString(),
    }),
    sendWebPush(
      { workspaceId: input.workspaceId },
      {
        title: `নতুন অর্ডার: ${input.orderCode}`,
        body: `${input.customerName} এর অর্ডার AI নিয়েছে। কনফার্ম করতে দেখুন।`,
        tag: `order-${input.orderCode}`,
        url: "/dashboard/orders",
      },
      "orders",
    ),
  ]);
}

export async function sendAiBookingCreatedNotification(input: {
  workspaceId: string;
  bookingCode: string;
  customerName: string;
  serviceTitle: string;
}): Promise<void> {
  await Promise.allSettled([
    triggerPusher(workspaceChannel(input.workspaceId), "ai-booking", {
      bookingCode: input.bookingCode,
      customerName: input.customerName,
      serviceTitle: input.serviceTitle,
      createdAt: new Date().toISOString(),
    }),
    sendWebPush(
      { workspaceId: input.workspaceId },
      {
        title: `নতুন বুকিং: ${input.bookingCode}`,
        body: `${input.customerName} — ${input.serviceTitle}`,
        tag: `booking-${input.bookingCode}`,
        url: "/dashboard/bookings",
      },
      "orders",
    ),
  ]);
}

/**
 * Tells the merchant their top-up was approved or rejected: a live Pusher event for open tabs,
 * plus a Web Push so they hear about it even with the dashboard closed.
 */
export async function sendWorkspaceTopupReviewedNotification(input: {
  workspaceId: string;
  requestId: string;
  decision: "APPROVED" | "REJECTED";
  credits: number;
  amountBdt: number;
  packageName: string;
  adminNote?: string | null;
}): Promise<void> {
  const approved = input.decision === "APPROVED";
  const note = input.adminNote?.trim().slice(0, 140) || "";

  await Promise.allSettled([
    triggerPusher(workspaceChannel(input.workspaceId), "topup-reviewed", {
      requestId: input.requestId,
      decision: input.decision,
      credits: input.credits,
      amountBdt: input.amountBdt,
      packageName: input.packageName,
      adminNote: input.adminNote ?? null,
      reviewedAt: new Date().toISOString(),
    }),
    sendWebPush(
      { workspaceId: input.workspaceId },
      {
        title: approved ? `টপ-আপ অ্যাপ্রুভ হয়েছে (+${input.credits} ক্রেডিট)` : "টপ-আপ রিকোয়েস্ট রিজেক্ট হয়েছে",
        body:
          note ||
          (approved
            ? `${input.packageName} প্যাকেজটি আপনার ব্যালেন্সে যোগ হয়েছে।`
            : `${input.packageName} রিকোয়েস্টটি রিজেক্ট করা হয়েছে।`),
        tag: `topup-${input.requestId}`,
        url: "/dashboard/topup",
      },
      "topup",
    ),
  ]);
}

/** Balance at or below which the merchant is warned that AI replies are about to stop. */
export const LOW_CREDIT_THRESHOLD = 30;

/**
 * Warns the merchant (live toast + Web Push, even with the dashboard closed) when their balance
 * drops below LOW_CREDIT_THRESHOLD, and again when it runs out: with no credits, Messenger and
 * Instagram customers get no AI reply at all.
 */
export async function sendLowCreditNotification(input: { workspaceId: string; balance: number }): Promise<void> {
  const exhausted = input.balance <= 0;
  await Promise.allSettled([
    triggerPusher(workspaceChannel(input.workspaceId), "credits-low", {
      balance: input.balance,
      exhausted,
      createdAt: new Date().toISOString(),
    }),
    sendWebPush(
      { workspaceId: input.workspaceId },
      {
        title: exhausted ? "ক্রেডিট শেষ — AI রিপ্লাই বন্ধ" : `ক্রেডিট কম: আর ${input.balance}টি বাকি`,
        body: exhausted
          ? "কাস্টমাররা এখন AI উত্তর পাচ্ছেন না। এখনই টপ-আপ করুন।"
          : "ক্রেডিট শেষ হলে কাস্টমাররা AI উত্তর পাবেন না। আগেই টপ-আপ করে রাখুন।",
        tag: `credits-low-${input.workspaceId}`,
        url: "/dashboard/topup",
      },
      "credits",
    ),
  ]);
}

/** The workspace's unreplied-comment count changed (new unreplied comment, or one was answered). */
export async function sendWorkspaceCommentNotification(workspaceId: string): Promise<void> {
  await triggerPusher(workspaceChannel(workspaceId), "comment-unreplied", {
    createdAt: new Date().toISOString(),
  });
}

/** A comment was hidden automatically (abusive or spam): live toast + Web Push. */
export async function sendCommentHiddenNotification(input: {
  workspaceId: string;
  commentId: string;
  authorName: string | null;
  text: string;
  reason: "ABUSIVE" | "SPAM";
}): Promise<void> {
  const preview = input.text.replace(/\s+/g, " ").trim().slice(0, 120);
  const who = input.authorName || "একজন";
  await Promise.allSettled([
    triggerPusher(workspaceChannel(input.workspaceId), "comment-hidden", {
      commentId: input.commentId,
      authorName: input.authorName,
      preview,
      reason: input.reason,
      createdAt: new Date().toISOString(),
    }),
    sendWebPush(
      { workspaceId: input.workspaceId },
      {
        title: input.reason === "SPAM" ? `স্প্যাম কমেন্ট হাইড করা হয়েছে: ${who}` : `খারাপ কমেন্ট হাইড করা হয়েছে: ${who}`,
        body: preview || "কমেন্টটি অটো-হাইড করা হয়েছে",
        tag: `comment-hidden-${input.commentId}`,
        url: "/dashboard/comments?hidden=1",
      },
      "comments",
    ),
  ]);
}

/**
 * Dispatches background Web Push system notification to a merchant's subscribed devices
 * when the Super Admin replies in Support Chat (works even if the browser tab is closed).
 */
export async function sendSupportReplyPushNotification(params: {
  workspaceId: string;
  preview: string;
}): Promise<void> {
  const preview = params.preview.trim().slice(0, 140);
  await Promise.allSettled([
    triggerPusher(workspaceChannel(params.workspaceId), "support-reply", {
      preview,
      createdAt: new Date().toISOString(),
    }),
    sendWebPush(
      { workspaceId: params.workspaceId },
      {
        title: "সুপার অ্যাডমিন থেকে নতুন মেসেজ",
        body: preview || "সাপোর্ট চ্যাটে নতুন উত্তর এসেছে",
        tag: `support-${params.workspaceId}`,
        url: "/dashboard",
      },
      "support",
    ),
  ]);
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
  const preview = input.description.replace(/\s+/g, " ").trim().slice(0, 140);
  await Promise.allSettled([
    triggerPusher(ANNOUNCEMENTS_CHANNEL, "announcement", {
      id: input.id,
      title: input.title,
      category: input.category,
      preview,
      createdAt: new Date().toISOString(),
    }),
    sendWebPush(
      {},
      {
        title: `নতুন অ্যানাউন্সমেন্ট: ${input.title}`,
        body: preview || "অ্যাডমিন থেকে নতুন আপডেট এসেছে",
        tag: `announcement-${input.id}`,
        url: "/dashboard/announcements",
      },
      "announcements",
    ),
  ]);
}

/** Tells the owner that someone accepted their invite (live toast + Web Push; members' push is filtered to owners). */
export async function sendTeamJoinedNotification(input: { workspaceId: string; memberName: string }): Promise<void> {
  await Promise.allSettled([
    triggerPusher(workspaceChannel(input.workspaceId), "team-joined", {
      memberName: input.memberName,
      createdAt: new Date().toISOString(),
    }),
    sendWebPush(
      { workspaceId: input.workspaceId },
      {
        title: "নতুন টিম মেম্বার",
        body: `${input.memberName} আপনার ইনভাইট গ্রহণ করে মডারেটর হিসেবে যোগ দিয়েছেন।`,
        tag: `team-joined-${input.workspaceId}`,
        url: "/dashboard/team",
      },
      "team",
    ),
  ]);
}

/** Tells a team member a chat was assigned to them (live toast for that member + Web Push to them only). */
export async function sendChatAssignedNotification(input: {
  workspaceId: string;
  conversationId: string;
  assigneeId: string;
  customerName: string;
  byName: string;
}): Promise<void> {
  await Promise.allSettled([
    triggerPusher(workspaceChannel(input.workspaceId), "chat-assigned", {
      conversationId: input.conversationId,
      assigneeId: input.assigneeId,
      customerName: input.customerName,
      byName: input.byName,
    }),
    sendWebPush(
      { workspaceId: input.workspaceId, userId: input.assigneeId },
      {
        title: "নতুন চ্যাট আপনাকে দেওয়া হয়েছে",
        body: `${input.byName} আপনাকে ${input.customerName}-এর চ্যাটটি দিয়েছেন।`,
        tag: `assigned-${input.conversationId}`,
        url: `/dashboard/inbox?c=${input.conversationId}`,
      },
      "human",
    ),
  ]);
}

/** Live "X is typing a reply" for teammates looking at the same chat. No push, no storage. */
export async function sendAgentTypingEvent(input: { workspaceId: string; conversationId: string; userId: string; name: string }): Promise<void> {
  await triggerPusher(workspaceChannel(input.workspaceId), "agent-typing", {
    conversationId: input.conversationId,
    userId: input.userId,
    name: input.name,
  });
}
