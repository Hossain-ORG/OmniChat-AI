import type { ChannelType, CreditTxType, OrderStatus, WorkspaceStatus } from "@prisma/client";
import { Ban, CheckCircle2, Clock, Globe, XCircle } from "lucide-react";
import { FacebookIcon, InstagramIcon } from "./brand-icons";
import { Badge } from "@/components/ui/badge";

export const CHANNEL_LABEL: Record<ChannelType, string> = { MESSENGER: "Messenger", INSTAGRAM: "Instagram", WEB: "Website" };

export function ChannelBadge({ type }: { type: ChannelType }) {
  if (type === "MESSENGER")
    return (
      <Badge variant="info">
        <FacebookIcon /> Messenger
      </Badge>
    );
  if (type === "INSTAGRAM")
    return (
      <Badge variant="violet">
        <InstagramIcon /> Instagram
      </Badge>
    );
  return (
    <Badge variant="brand">
      <Globe /> Website
    </Badge>
  );
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  if (status === "CONFIRMED")
    return (
      <Badge variant="success">
        <CheckCircle2 /> Confirmed
      </Badge>
    );
  if (status === "CANCELLED")
    return (
      <Badge variant="destructive">
        <XCircle /> Cancelled
      </Badge>
    );
  return (
    <Badge variant="warning">
      <Clock /> Pending
    </Badge>
  );
}

export function WorkspaceStatusBadge({ status }: { status: WorkspaceStatus }) {
  return status === "ACTIVE" ? (
    <Badge variant="success">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Active
    </Badge>
  ) : (
    <Badge variant="destructive">
      <Ban /> Suspended
    </Badge>
  );
}

const TX_LABEL: Record<CreditTxType, { label: string; variant: "muted" | "success" | "info" | "brand" | "destructive" }> = {
  USAGE: { label: "AI usage", variant: "muted" },
  TOPUP: { label: "Top-up", variant: "success" },
  GRANT: { label: "Free grant", variant: "info" },
  BONUS: { label: "Welcome bonus", variant: "info" },
  ADMIN_GRANT: { label: "Admin grant", variant: "brand" },
  ADMIN_DEDUCT: { label: "Admin deduct", variant: "destructive" },
};

export function CreditTxBadge({ type }: { type: CreditTxType }) {
  const t = TX_LABEL[type];
  return <Badge variant={t.variant}>{t.label}</Badge>;
}
