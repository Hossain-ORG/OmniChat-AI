"use client";

import { AlertTriangle, Ban, CheckCircle2, Clock, Hourglass, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export type PaymentStatusKind = "checking" | "cancelled" | "expired" | "waiting" | "unfinished" | "pending" | "added" | "rejected";

const LOOK = {
  checking: { variant: "warning", Icon: AlertTriangle, bn: "যাচাই চলছে", en: "Being checked" },
  cancelled: { variant: "destructive", Icon: Ban, bn: "বাতিল", en: "Cancelled" },
  expired: { variant: "muted", Icon: Hourglass, bn: "সময় শেষ", en: "Expired" },
  waiting: { variant: "info", Icon: Clock, bn: "অপেক্ষমাণ", en: "Waiting" },
  unfinished: { variant: "muted", Icon: Clock, bn: "অসম্পূর্ণ", en: "Not completed" },
  pending: { variant: "warning", Icon: Clock, bn: "যাচাই চলছে", en: "Pending" },
  added: { variant: "success", Icon: CheckCircle2, bn: "ক্রেডিট যোগ হয়েছে", en: "Credits added" },
  rejected: { variant: "destructive", Icon: XCircle, bn: "রিজেক্ট", en: "Rejected" },
} as const;

/**
 * A row's status on the top-up page. Drawn in the browser on purpose: many rows repeat the same icon, and
 * server-drawn icons share one object that React's page data then points back to, which on this page could
 * leave a filter switch hanging without ever showing the new list.
 */
export function PaymentStatusBadge({ kind, bn }: { kind: PaymentStatusKind; bn: boolean }) {
  const { variant, Icon, ...text } = LOOK[kind];
  return (
    <Badge variant={variant}>
      <Icon /> {bn ? text.bn : text.en}
    </Badge>
  );
}
