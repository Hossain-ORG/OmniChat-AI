import {
  Bell,
  CreditCard,
  Headset,
  Megaphone,
  MessageCircle,
  MessageSquareText,
  ShoppingBag,
  Users,
  Wallet,
} from "lucide-react";
import type { NotificationType } from "@/lib/notification-prefs";

/** One icon per notification type, used by the notification switches in Settings and My account. */
export const NOTIFICATION_ICONS: Record<NotificationType, typeof Bell> = {
  human: MessageCircle,
  orders: ShoppingBag,
  comments: MessageSquareText,
  credits: Wallet,
  topup: CreditCard,
  support: Headset,
  announcements: Megaphone,
  team: Users,
};
