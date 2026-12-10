import type { ChannelType, CreditTxType, OrderSource, OrderStatus, WorkspaceStatus } from "@prisma/client";
import { Ban, Bot, CheckCircle2, Clock, FlaskConical, Globe, Layers, UserRound, XCircle } from "lucide-react";
import { FacebookIcon, InstagramIcon } from "./brand-icons";
import { Badge } from "@/components/ui/badge";
import type { Lang } from "@/lib/i18n";

export const CHANNEL_LABEL: Record<ChannelType, string> = {
  MESSENGER: "Messenger",
  INSTAGRAM: "Instagram",
  WEB: "Website",
  OTHERS: "Others",
};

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
  if (type === "OTHERS")
    return (
      <Badge variant="muted">
        <Layers /> Others
      </Badge>
    );
  return (
    <Badge variant="brand">
      <Globe /> Website
    </Badge>
  );
}

export function OrderSourceBadge({ source, lang = "en" }: { source: OrderSource; lang?: Lang }) {
  if (source === "MANUAL") {
    return (
      <Badge variant="violet">
        <UserRound /> {lang === "bn" ? "ইউজার" : "Manual"}
      </Badge>
    );
  }
  return (
    <Badge variant="info">
      <Bot /> AI
    </Badge>
  );
}

export function TestOrderBadge({ lang = "en", sandbox = false }: { lang?: Lang; sandbox?: boolean }) {
  return (
    <Badge variant="warning">
      <FlaskConical /> {sandbox ? (lang === "bn" ? "পরীক্ষা চ্যাট" : "Test chat") : lang === "bn" ? "টেস্ট" : "Test"}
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

export function WorkspaceStatusBadge({ status, lang = "en" }: { status: WorkspaceStatus; lang?: Lang }) {
  return status === "ACTIVE" ? (
    <Badge variant="success">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {lang === "bn" ? "সক্রিয়" : "Active"}
    </Badge>
  ) : (
    <Badge variant="destructive">
      <Ban /> {lang === "bn" ? "সাসপেন্ডেড" : "Suspended"}
    </Badge>
  );
}

const TX_LABEL: Record<CreditTxType, { label: string; bnLabel: string; variant: "muted" | "success" | "info" | "brand" | "destructive" }> = {
  USAGE: { label: "AI usage", bnLabel: "AI ব্যবহার", variant: "muted" },
  TOPUP: { label: "Top-up", bnLabel: "টপ-আপ", variant: "success" },
  GRANT: { label: "Free grant", bnLabel: "ফ্রি ক্রেডিট", variant: "info" },
  BONUS: { label: "Welcome bonus", bnLabel: "স্বাগতম বোনাস", variant: "info" },
  ADMIN_GRANT: { label: "Admin grant", bnLabel: "অ্যাডমিন গ্রান্ট", variant: "brand" },
  ADMIN_DEDUCT: { label: "Admin deduct", bnLabel: "অ্যাডমিন কর্তন", variant: "destructive" },
};

export function CreditTxBadge({ type, lang = "en" }: { type: CreditTxType; lang?: Lang }) {
  const t = TX_LABEL[type];
  return <Badge variant={t.variant}>{lang === "bn" ? t.bnLabel : t.label}</Badge>;
}
