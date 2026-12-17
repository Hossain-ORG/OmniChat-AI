import {
  AlertTriangle,
  Bell,
  CalendarCheck,
  CalendarClock,
  CreditCard,
  EyeOff,
  Headset,
  KeyRound,
  Megaphone,
  MessageSquareWarning,
  ShoppingBag,
  UserPlus,
  UserRoundCheck,
  Wallet,
  type LucideIcon,
} from "lucide-react";

/** Icon, colour and label of each stored notification type (src/lib/notification-store.ts). */
export const NOTIFICATION_TYPE_META: Record<string, { icon: LucideIcon; color: string; bn: string; en: string }> = {
  // Business panels
  human: { icon: MessageSquareWarning, color: "text-amber-400", bn: "কাস্টমার মেসেজ", en: "Customer message" },
  assigned: { icon: UserRoundCheck, color: "text-sky-400", bn: "চ্যাট দেওয়া হয়েছে", en: "Chat assigned" },
  order: { icon: ShoppingBag, color: "text-emerald-400", bn: "অর্ডার", en: "Order" },
  booking: { icon: CalendarCheck, color: "text-emerald-400", bn: "বুকিং", en: "Booking" },
  comment: { icon: EyeOff, color: "text-rose-400", bn: "কমেন্ট", en: "Comment" },
  credits: { icon: AlertTriangle, color: "text-amber-400", bn: "ক্রেডিট", en: "Credits" },
  topup: { icon: Wallet, color: "text-violet-400", bn: "টপ-আপ", en: "Top-up" },
  support: { icon: Headset, color: "text-sky-400", bn: "সাপোর্ট", en: "Support" },
  announcement: { icon: Megaphone, color: "text-fuchsia-400", bn: "ঘোষণা", en: "Announcement" },
  team: { icon: UserPlus, color: "text-sky-400", bn: "টিম", en: "Team" },
  // Super admin
  "topup-request": { icon: CreditCard, color: "text-violet-400", bn: "টপ-আপ", en: "Top-up" },
  "payment-review": { icon: AlertTriangle, color: "text-rose-400", bn: "পেমেন্ট যাচাই", en: "Payment check" },
  renewal: { icon: CalendarClock, color: "text-sky-400", bn: "রিনিউ", en: "Renewal" },
  "ai-key": { icon: KeyRound, color: "text-rose-400", bn: "AI key", en: "AI key" },
};

export function notificationMeta(type: string) {
  return NOTIFICATION_TYPE_META[type] ?? { icon: Bell, color: "text-slate-400", bn: "নোটিফিকেশন", en: "Notification" };
}

/** Types each panel can show, for the Notifications page filter. */
export const MERCHANT_NOTIFICATION_TYPES = ["human", "assigned", "order", "booking", "comment", "credits", "topup", "support", "announcement", "team"] as const;
export const ADMIN_NOTIFICATION_TYPES = ["topup-request", "payment-review", "support", "renewal", "ai-key"] as const;
