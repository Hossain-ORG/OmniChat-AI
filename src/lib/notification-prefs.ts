/**
 * Notification types a merchant can silence. A silenced type still shows in the app (bell, badges,
 * toasts), but plays no sound and sends no system (push) notification. Safe to import from client code.
 */
export const NOTIFICATION_TYPES = ["human", "orders", "comments", "credits", "topup", "support", "announcements", "team"] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_LABELS: Record<NotificationType, { bn: string; en: string; bnHint: string; enHint: string }> = {
  human: {
    bn: "কাস্টমারের মেসেজ (হিউম্যান দরকার)",
    en: "Customer messages needing you",
    bnHint: "AI হ্যান্ডঅফ করলে বা হিউম্যান মোডে কাস্টমার মেসেজ দিলে।",
    enHint: "When the AI hands a chat over, or a customer writes during human takeover.",
  },
  orders: {
    bn: "নতুন অর্ডার ও বুকিং",
    en: "New orders & bookings",
    bnHint: "AI কোনো অর্ডার বা বুকিং নিলে।",
    enHint: "When the AI takes an order or a booking.",
  },
  comments: {
    bn: "কমেন্ট (হাইড করা)",
    en: "Comments (hidden)",
    bnHint: "খারাপ বা স্প্যাম কমেন্ট অটো-হাইড হলে।",
    enHint: "When an abusive or spam comment is hidden automatically.",
  },
  credits: {
    bn: "ক্রেডিট কম / শেষ",
    en: "Low or empty credits",
    bnHint: "ব্যালেন্স কমে গেলে বা শেষ হলে।",
    enHint: "When your balance runs low or runs out.",
  },
  topup: {
    bn: "টপ-আপ অ্যাপ্রুভ / রিজেক্ট",
    en: "Top-up approved / rejected",
    bnHint: "আপনার টপ-আপ রিকোয়েস্ট রিভিউ হলে।",
    enHint: "When your top-up request is reviewed.",
  },
  support: {
    bn: "সাপোর্ট টিমের উত্তর",
    en: "Support team replies",
    bnHint: "সাপোর্ট চ্যাটে আমাদের টিম উত্তর দিলে।",
    enHint: "When our team answers you in support chat.",
  },
  team: {
    bn: "টিম (মালিকের জন্য)",
    en: "Team (owner)",
    bnHint: "কেউ আপনার ইনভাইট গ্রহণ করে টিমে যোগ দিলে।",
    enHint: "When someone accepts your invite and joins the team.",
  },
  announcements: {
    bn: "নতুন ঘোষণা",
    en: "New announcements",
    bnHint: "প্ল্যাটফর্মের নতুন আপডেট বা ঘোষণা এলে।",
    enHint: "Platform updates and announcements.",
  },
};

export function isNotificationMuted(muted: readonly string[] | null | undefined, type: NotificationType): boolean {
  return Boolean(muted?.includes(type));
}
