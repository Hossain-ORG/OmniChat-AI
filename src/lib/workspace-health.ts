import type { BusinessType, ChannelType } from "@prisma/client";

export interface WorkspaceHealthCheckItem {
  key: string;
  labelBn: string;
  labelEn: string;
  done: boolean;
  optional?: boolean;
}

export interface WorkspaceHealthSummary {
  percent: number;
  completedCount: number;
  totalCount: number;
  hasFacebook: boolean;
  hasInstagram: boolean;
  items: WorkspaceHealthCheckItem[];
}

export function getBusinessTypeLabel(type: BusinessType, bn: boolean): string {
  switch (type) {
    case "PRODUCT_STORE":
      return bn ? "পণ্য বিক্রি" : "Product Store";
    case "SERVICE_BUSINESS":
      return bn ? "সার্ভিস ব্যবসা" : "Service Business";
    case "BOTH":
      return bn ? "পণ্য ও সার্ভিস" : "Products & Services";
    case "CONTENT_CREATOR":
      return bn ? "কনটেন্ট ক্রিয়েটর" : "Content Creator";
  }
}

export function computeWorkspaceHealth(params: {
  businessType: BusinessType;
  onboardingCompleted: boolean;
  businessDescription: string | null;
  logoUrl: string | null;
  paymentPolicy: string | null;
  supportPhone: string | null;
  aiEnabled: boolean;
  commentPublicReply: boolean;
  commentInboxMessage: boolean;
  channels: Array<{ type: ChannelType; isActive: boolean }>;
  counts: {
    products: number;
    services: number;
    creatorPostResources: number;
  };
}): WorkspaceHealthSummary {
  const hasFacebook = params.channels.some((c) => c.type === "MESSENGER" && c.isActive);
  const hasInstagram = params.channels.some((c) => c.type === "INSTAGRAM" && c.isActive);
  const isCreator = params.businessType === "CONTENT_CREATOR";

  const hasCatalog =
    params.businessType === "PRODUCT_STORE"
      ? params.counts.products > 0
      : params.businessType === "SERVICE_BUSINESS"
        ? params.counts.services > 0
        : params.businessType === "BOTH"
          ? params.counts.products > 0 || params.counts.services > 0
          : params.counts.creatorPostResources > 0;

  const items: WorkspaceHealthCheckItem[] = [
    {
      key: "onboarding",
      labelBn: "প্রোফাইলের ধরন নির্বাচন",
      labelEn: "Profile type selected",
      done: params.onboardingCompleted,
    },
    {
      key: "description",
      labelBn: isCreator ? "পেজ সম্পর্কে তথ্য" : "বিজনেস সম্পর্কে তথ্য",
      labelEn: isCreator ? "Page description" : "Business description",
      done: Boolean(params.businessDescription?.trim()),
    },
    {
      key: "logo",
      labelBn: isCreator ? "প্রোফাইল ছবি / লোগো" : "বিজনেস লোগো",
      labelEn: "Logo / profile photo",
      done: Boolean(params.logoUrl?.trim()),
    },
    {
      key: "facebook",
      labelBn: "Facebook পেজ কানেক্ট",
      labelEn: "Facebook Page connected",
      done: hasFacebook,
    },
    {
      key: "instagram",
      labelBn: "Instagram অ্যাকাউন্ট কানেক্ট",
      labelEn: "Instagram connected",
      done: hasInstagram,
      optional: true,
    },
    {
      key: "catalog",
      labelBn: isCreator
        ? "পোস্ট রিসোর্স যুক্ত"
        : params.businessType === "SERVICE_BUSINESS"
          ? "সার্ভিস যুক্ত"
          : "প্রোডাক্ট / সার্ভিস যুক্ত",
      labelEn: isCreator ? "Post resources added" : "Catalog items added",
      done: hasCatalog,
    },
    {
      key: "rules",
      labelBn: isCreator ? "কমেন্ট রিপ্লাই চালু" : "পেমেন্ট ও সাপোর্ট তথ্য",
      labelEn: isCreator ? "Comment reply enabled" : "Payment & support info",
      done: isCreator
        ? params.commentPublicReply || params.commentInboxMessage
        : Boolean(params.paymentPolicy?.trim() || params.supportPhone?.trim()),
    },
    {
      key: "ai",
      labelBn: "AI অটো-রিপ্লাই চালু",
      labelEn: "AI auto-reply active",
      done: params.aiEnabled,
    },
  ];

  const requiredItems = items.filter((i) => !i.optional);
  const completedCount = requiredItems.filter((i) => i.done).length;
  const totalCount = requiredItems.length;
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return {
    percent,
    completedCount,
    totalCount,
    hasFacebook,
    hasInstagram,
    items,
  };
}
