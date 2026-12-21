import * as webpush from "web-push";
import type { Prisma } from "@prisma/client";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { ADMIN_ALERTS_CHANNEL, ANNOUNCEMENTS_CHANNEL, workspaceChannel } from "@/lib/realtime-channels";
import { isNotificationMuted, type NotificationType } from "@/lib/notification-prefs";
import { canReceiveNotification, hasModule, type ModuleKey } from "@/lib/permissions";
import { recordNotification } from "@/lib/notification-store";
import { getPusher, triggerPusher } from "@/lib/pusher-server";
import { dhakaDateKey, inTimeWindow } from "@/lib/schedule";

export { getPusher };

let vapidConfigured = false;
function ensureWebPush(): boolean {
  if (!env.webPushEnabled) return false;
  if (!vapidConfigured) {
    webpush.setVapidDetails(env.vapidSubject, env.vapidPublicKey!, env.vapidPrivateKey!);
    vapidConfigured = true;
  }
  return true;
}

interface WebPushPayload {
  /** Bangla text (the default language). */
  title: string;
  body: string;
  /** English text for members who use the dashboard in English; falls back to the Bangla. */
  titleEn?: string;
  bodyEn?: string;
  tag: string;
  url: string;
}

/**
 * Sends a Web Push to every matching subscription and prunes endpoints the browser has revoked.
 * Skips members who lack the module for this type, or who silenced it in their notification settings.
 */
async function sendWebPush(
  where: Prisma.PushSubscriptionWhereInput,
  payload: WebPushPayload,
  type: NotificationType,
  /** A narrower module than the type implies (an order needs "orders", not just "bookings"). */
  needModule?: ModuleKey,
): Promise<void> {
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
      select: {
        userId: true,
        workspaceId: true,
        role: true,
        permissions: true,
        mutedNotifications: true,
        quietHoursStart: true,
        quietHoursEnd: true,
        user: { select: { uiLanguage: true } },
      },
    });
    const byKey = new Map(members.map((m) => [`${m.userId}:${m.workspaceId}`, m]));
    const subs = all.filter((s) => {
      const m = byKey.get(`${s.userId}:${s.workspaceId}`);
      return (
        m &&
        canReceiveNotification(m, type) &&
        (!needModule || hasModule(m, needModule)) &&
        !isNotificationMuted(m.mutedNotifications, type)
      );
    });
    if (subs.length === 0) return;

    await Promise.all(
      subs.map(async (sub) => {
        const m = byKey.get(`${sub.userId}:${sub.workspaceId}`)!;
        const en = m.user.uiLanguage === "en";
        // Quiet hours: the notification still arrives, but without sound or vibration.
        const quiet = m.quietHoursStart != null && m.quietHoursEnd != null && inTimeWindow(m.quietHoursStart, m.quietHoursEnd);
        const json = JSON.stringify({
          title: en ? (payload.titleEn ?? payload.title) : payload.title,
          body: en ? (payload.bodyEn ?? payload.body) : payload.body,
          tag: payload.tag,
          url: payload.url,
          silent: quiet,
        });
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

  // One row per chat: each new message refreshes it and makes it unread again.
  // Saved first, so a bell refresh triggered by the live event already finds it.
  await recordNotification({
    audience: "WORKSPACE",
    workspaceId: input.workspaceId,
    type: "human",
    module: "inbox",
    titleBn: title,
    titleEn: input.isHandoff ? `AI handoff: ${input.customerName}` : `New message (human): ${input.customerName}`,
    bodyBn: body,
    bodyEn: input.preview.trim().slice(0, 140) || "New customer message",
    href: `/dashboard/inbox?c=${input.conversationId}`,
    dedupeKey: `human:${input.conversationId}`,
  });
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
      {
        title,
        body,
        titleEn: input.isHandoff ? `AI handoff: ${input.customerName}` : `New message (human): ${input.customerName}`,
        bodyEn: input.preview.trim().slice(0, 140) || "New customer message",
        tag: `human-${input.conversationId}`,
        url: `/dashboard/inbox?c=${input.conversationId}`,
      },
      "human",
    ),
  ]);
}

/** Super admin: credits bought online, a payment that needs a manual check, or a support chat that needs a reply. Saved, then a live event. */
export async function sendAdminAlertNotification(
  input:
    | { type: "payment"; workspaceName: string; packageName: string; amountBdt: number; transactionId: string }
    | {
        type: "payment-review";
        paymentId: string;
        workspaceId: string | null;
        workspaceName: string | null;
        reasonBn: string;
        reasonEn: string;
        detail: string;
      }
    | { type: "support"; workspaceName: string; threadId: string; preview?: string | null },
): Promise<void> {
  if (input.type === "payment") {
    await recordNotification({
      audience: "ADMIN",
      type: "topup-request",
      titleBn: `ক্রেডিট কেনা হয়েছে: ${input.workspaceName}`,
      titleEn: `Credits purchased: ${input.workspaceName}`,
      bodyBn: `${input.packageName} · ৳${input.amountBdt} · TrxID ${input.transactionId}`,
      bodyEn: `${input.packageName} · ${input.amountBdt} BDT · TrxID ${input.transactionId}`,
      href: `/admin/topups?q=${encodeURIComponent(input.transactionId)}`,
    });
  } else if (input.type === "payment-review") {
    await recordNotification({
      audience: "ADMIN",
      type: "payment-review",
      titleBn: `পেমেন্ট এসেছে, ক্রেডিট যায়নি: ${input.workspaceName ?? "অজানা অর্ডার"}`,
      titleEn: `Payment received, no credits given: ${input.workspaceName ?? "unknown order"}`,
      bodyBn: `${input.reasonBn} · ${input.detail}`,
      bodyEn: `${input.reasonEn} · ${input.detail}`,
      href: `/admin/payments?status=review&q=${encodeURIComponent(input.paymentId)}`,
      dedupeKey: `payment-review:${input.paymentId}`,
    });
  } else {
    // One row per support chat: each new message refreshes it.
    await recordNotification({
      audience: "ADMIN",
      type: "support",
      titleBn: `সাপোর্টে উত্তর দরকার: ${input.workspaceName}`,
      titleEn: `Support needs a reply: ${input.workspaceName}`,
      bodyBn: input.preview ?? null,
      bodyEn: input.preview ?? null,
      href: `/admin/support?t=${input.threadId}`,
      dedupeKey: `admin-support:${input.threadId}`,
    });
  }
  await triggerPusher(ADMIN_ALERTS_CHANNEL, "alert", { type: input.type, createdAt: new Date().toISOString() });
}

/** A paid item (domain, hosting...) is due for renewal soon (src/lib/finance.ts). */
export async function sendAdminRenewalAlert(input: { titleBn: string; titleEn: string; detail?: string; detailEn?: string; id: string }): Promise<void> {
  // One row per item: the 1-day reminder replaces the 7-day one and is unread again.
  await recordNotification({
    audience: "ADMIN",
    type: "renewal",
    titleBn: input.titleBn,
    titleEn: input.titleEn,
    bodyBn: input.detail ?? null,
    bodyEn: input.detailEn ?? input.detail ?? null,
    href: "/admin/finance",
    dedupeKey: `renewal:${input.id}`,
  });
  await triggerPusher(ADMIN_ALERTS_CHANNEL, "renewal", { ...input, createdAt: new Date().toISOString() });
}

/** A key in the AI key pool hit its limit or was rejected (src/lib/ai-keys.ts). */
export async function sendAdminAiKeyAlert(input: { titleBn: string; titleEn: string; detail?: string; detailBn?: string }): Promise<void> {
  await recordNotification({
    audience: "ADMIN",
    type: "ai-key",
    titleBn: input.titleBn,
    titleEn: input.titleEn,
    bodyBn: input.detailBn ?? input.detail ?? null,
    bodyEn: input.detail ?? null,
    href: "/admin/ai-keys",
  });
  await triggerPusher(ADMIN_ALERTS_CHANNEL, "ai-key", { ...input, createdAt: new Date().toISOString() });
}

export async function sendAiOrderCreatedNotification(input: {
  workspaceId: string;
  orderCode: string;
  customerName: string;
}): Promise<void> {
  // Saved first, so a bell refresh triggered by the live event already finds it.
  await recordNotification({
    audience: "WORKSPACE",
    workspaceId: input.workspaceId,
    type: "order",
    module: "orders",
    titleBn: `নতুন অর্ডার: ${input.orderCode}`,
    titleEn: `New order: ${input.orderCode}`,
    bodyBn: `${input.customerName} এর অর্ডার AI নিয়েছে। কনফার্ম করতে দেখুন।`,
    bodyEn: `The AI took ${input.customerName}'s order. Open it to confirm.`,
    href: `/dashboard/orders?q=${encodeURIComponent(input.orderCode)}`,
  });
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
        titleEn: `New order: ${input.orderCode}`,
        bodyEn: `The AI took ${input.customerName}'s order. Open it to confirm.`,
        tag: `order-${input.orderCode}`,
        url: `/dashboard/orders?q=${encodeURIComponent(input.orderCode)}`,
      },
      "orders",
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
  // Saved first, so a bell refresh triggered by the live event already finds it.
  await recordNotification({
    audience: "WORKSPACE",
    workspaceId: input.workspaceId,
    type: "booking",
    module: "bookings",
    titleBn: `নতুন বুকিং: ${input.bookingCode}`,
    titleEn: `New booking: ${input.bookingCode}`,
    bodyBn: `${input.customerName} — ${input.serviceTitle}`,
    bodyEn: `${input.customerName} — ${input.serviceTitle}`,
    href: `/dashboard/bookings?q=${encodeURIComponent(input.bookingCode)}`,
  });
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
        titleEn: `New booking: ${input.bookingCode}`,
        tag: `booking-${input.bookingCode}`,
        url: `/dashboard/bookings?q=${encodeURIComponent(input.bookingCode)}`,
      },
      "orders",
      "bookings",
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

  // Saved first, so a bell refresh triggered by the live event already finds it.
  await recordNotification({
    audience: "WORKSPACE",
    workspaceId: input.workspaceId,
    type: "topup",
    module: "billing",
    titleBn: approved ? `টপ-আপ অ্যাপ্রুভ হয়েছে (+${input.credits} ক্রেডিট)` : "টপ-আপ রিকোয়েস্ট রিজেক্ট হয়েছে",
    titleEn: approved ? `Top-up approved (+${input.credits} credits)` : "Top-up request rejected",
    bodyBn: note || `${input.packageName} · ৳${input.amountBdt}`,
    bodyEn: note || `${input.packageName} · ${input.amountBdt} BDT`,
    href: "/dashboard/topup/history",
    dedupeKey: `topup:${input.requestId}`,
  });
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
        titleEn: approved ? `Top-up approved (+${input.credits} credits)` : "Top-up request rejected",
        bodyEn:
          note ||
          (approved ? `The ${input.packageName} package was added to your balance.` : `The ${input.packageName} request was rejected.`),
        tag: `topup-${input.requestId}`,
        url: "/dashboard/topup/history",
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
  // One row per business: the latest warning replaces the previous one.
  // Saved first, so a bell refresh triggered by the live event already finds it.
  await recordNotification({
    audience: "WORKSPACE",
    workspaceId: input.workspaceId,
    type: "credits",
    module: "billing",
    titleBn: exhausted ? "ক্রেডিট শেষ — AI রিপ্লাই বন্ধ" : `ক্রেডিট কম: আর ${input.balance}টি বাকি`,
    titleEn: exhausted ? "Credits used up — AI replies stopped" : `Low credits: ${input.balance} left`,
    bodyBn: exhausted ? "কাস্টমাররা এখন AI উত্তর পাচ্ছেন না। এখনই টপ-আপ করুন।" : "ক্রেডিট শেষ হলে কাস্টমাররা AI উত্তর পাবেন না। আগেই টপ-আপ করে রাখুন।",
    bodyEn: exhausted ? "Customers get no AI reply now. Top up to restart." : "Without credits, customers get no AI reply. Top up in time.",
    href: "/dashboard/topup",
    dedupeKey: `credits:${input.workspaceId}`,
  });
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
        titleEn: exhausted ? "Credits used up — AI replies stopped" : `Low credits: ${input.balance} left`,
        bodyEn: exhausted ? "Customers get no AI reply now. Top up to restart." : "Without credits, customers get no AI reply. Top up in time.",
        tag: `credits-low-${input.workspaceId}`,
        url: "/dashboard/topup",
      },
      "credits",
    ),
  ]);
}

/**
 * The AI hit the owner's daily credit limit: tells them once per day (bell, live toast, push).
 * The AI starts again at midnight, or as soon as the limit is raised in Settings.
 */
export async function sendDailyLimitNotification(input: { workspaceId: string; limit: number }): Promise<void> {
  const day = dhakaDateKey();
  const dedupeKey = `daily-limit:${input.workspaceId}:${day}`;
  // Once a day: a later reply that is also blocked must not ring again.
  const already = await prisma.notification.findFirst({ where: { dedupeKey }, select: { id: true } });
  if (already) return;
  const titleBn = "আজকের ক্রেডিট সীমা শেষ — AI থেমে আছে";
  const titleEn = "Today's credit limit reached — AI paused";
  const bodyBn = `আজ ${input.limit} ক্রেডিটের সীমা পূর্ণ হয়েছে। রাত ১২টার পর AI আবার চালু হবে, বা Settings থেকে সীমা বাড়ান।`;
  const bodyEn = `The ${input.limit}-credit daily limit is used up. The AI restarts at midnight, or raise the limit in Settings.`;
  await recordNotification({
    audience: "WORKSPACE",
    workspaceId: input.workspaceId,
    type: "credits",
    module: "settings",
    titleBn,
    titleEn,
    bodyBn,
    bodyEn,
    href: "/dashboard/settings?tab=ai",
    dedupeKey,
  });
  await Promise.allSettled([
    triggerPusher(workspaceChannel(input.workspaceId), "credits-low", {
      balance: null,
      exhausted: false,
      dailyLimit: input.limit,
      createdAt: new Date().toISOString(),
    }),
    sendWebPush(
      { workspaceId: input.workspaceId },
      { title: titleBn, body: bodyBn, titleEn, bodyEn, tag: `daily-limit-${input.workspaceId}`, url: "/dashboard/settings?tab=ai" },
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
  // Saved first, so a bell refresh triggered by the live event already finds it.
  await recordNotification({
    audience: "WORKSPACE",
    workspaceId: input.workspaceId,
    type: "comment",
    module: "comments",
    titleBn: input.reason === "SPAM" ? `স্প্যাম কমেন্ট হাইড করা হয়েছে: ${who}` : `খারাপ কমেন্ট হাইড করা হয়েছে: ${who}`,
    titleEn: input.reason === "SPAM" ? `Spam comment hidden: ${input.authorName || "Someone"}` : `Abusive comment hidden: ${input.authorName || "Someone"}`,
    bodyBn: preview || "কমেন্টটি অটো-হাইড করা হয়েছে",
    bodyEn: preview || "The comment was hidden automatically",
    href: "/dashboard/comments?hidden=1",
  });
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
        titleEn: input.reason === "SPAM" ? `Spam comment hidden: ${input.authorName || "Someone"}` : `Abusive comment hidden: ${input.authorName || "Someone"}`,
        bodyEn: preview || "The comment was hidden automatically",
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
  // Support chat is a floating widget, not a page: nothing to open from the list.
  // Saved first, so a bell refresh triggered by the live event already finds it.
  await recordNotification({
    audience: "WORKSPACE",
    workspaceId: params.workspaceId,
    type: "support",
    titleBn: "সুপার অ্যাডমিন থেকে নতুন মেসেজ",
    titleEn: "New message from support",
    bodyBn: preview || "সাপোর্ট চ্যাটে নতুন উত্তর এসেছে",
    bodyEn: preview || "Support replied in the support chat",
    href: null,
    dedupeKey: `support-reply:${params.workspaceId}`,
  });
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
        titleEn: "New message from support",
        bodyEn: preview || "Support replied in the support chat",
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
  // Saved first, so a bell refresh triggered by the live event already finds it.
  await recordNotification({
    audience: "ALL_WORKSPACES",
    type: "announcement",
    module: "announcements",
    titleBn: `নতুন ঘোষণা: ${input.title}`,
    titleEn: `New announcement: ${input.title}`,
    bodyBn: preview || null,
    bodyEn: preview || null,
    href: "/dashboard/announcements",
    dedupeKey: `announcement:${input.id}`,
  });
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
        titleEn: `New announcement: ${input.title}`,
        bodyEn: preview || "A new update from the Aialap team",
        tag: `announcement-${input.id}`,
        url: "/dashboard/announcements",
      },
      "announcements",
    ),
  ]);
}

/** Tells the owner that someone accepted their invite (live toast + Web Push; members' push is filtered to owners). */
export async function sendTeamJoinedNotification(input: { workspaceId: string; memberName: string }): Promise<void> {
  // Saved first, so a bell refresh triggered by the live event already finds it.
  await recordNotification({
    audience: "WORKSPACE",
    workspaceId: input.workspaceId,
    type: "team",
    ownerOnly: true,
    titleBn: "নতুন টিম মেম্বার",
    titleEn: "New team member",
    bodyBn: `${input.memberName} আপনার ইনভাইট গ্রহণ করে মডারেটর হিসেবে যোগ দিয়েছেন।`,
    bodyEn: `${input.memberName} accepted your invite and joined as a moderator.`,
    href: "/dashboard/team",
  });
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
        titleEn: "New team member",
        bodyEn: `${input.memberName} accepted your invite and joined as a moderator.`,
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
  // Saved first, so a bell refresh triggered by the live event already finds it.
  await recordNotification({
    audience: "WORKSPACE",
    workspaceId: input.workspaceId,
    userId: input.assigneeId,
    type: "assigned",
    module: "inbox",
    titleBn: "নতুন চ্যাট আপনাকে দেওয়া হয়েছে",
    titleEn: "A chat was assigned to you",
    bodyBn: `${input.byName} আপনাকে ${input.customerName}-এর চ্যাটটি দিয়েছেন।`,
    bodyEn: `${input.byName} gave you ${input.customerName}'s chat.`,
    href: `/dashboard/inbox?c=${input.conversationId}`,
  });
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
        titleEn: "A chat was assigned to you",
        bodyEn: `${input.byName} gave you ${input.customerName}'s chat.`,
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
