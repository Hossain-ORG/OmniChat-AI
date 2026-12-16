import { requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getLang, pageTitle } from "@/lib/i18n-server";
import { hasModule, isOwnerRole, type ModuleKey } from "@/lib/permissions";
import type { NotificationViewer } from "@/lib/notification-store";
import { PageHeader } from "@/components/shared/page-header";
import { NotificationsTable } from "@/components/shared/notifications-table";
import { MERCHANT_NOTIFICATION_TYPES } from "@/components/shared/notification-meta";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Notifications", "নোটিফিকেশন");

/** Stored type → what a member needs to get it (same as the module saved with each row). */
const NEEDS: Record<(typeof MERCHANT_NOTIFICATION_TYPES)[number], ModuleKey | "owner" | null> = {
  human: "inbox",
  assigned: "inbox",
  order: "orders",
  booking: "bookings",
  comment: "comments",
  credits: "billing",
  topup: "billing",
  support: null,
  announcement: "announcements",
  team: "owner",
};

/**
 * Every notification of this business the member may see. Open to every member: a moderator's list
 * is filtered to the modules they have (src/lib/notification-store.ts → visibleWhere).
 */
export default async function NotificationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ user, workspace, membership, access }, lang, sp] = await Promise.all([requireWorkspace(), getLang(), searchParams]);
  const bn = lang === "bn";
  const joined = await prisma.membership.findUnique({ where: { id: membership.id }, select: { createdAt: true } });
  const viewer: NotificationViewer = { kind: "member", userId: user.id, workspaceId: workspace.id, access, since: joined?.createdAt ?? null };
  const types = MERCHANT_NOTIFICATION_TYPES.filter((t) => {
    const need = NEEDS[t];
    return need === null || (need === "owner" ? isOwnerRole(access.role) : hasModule(access, need));
  });

  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow={bn ? "অ্যাকাউন্ট" : "Account"}
        title={bn ? "নোটিফিকেশন" : "Notifications"}
        description={
          bn
            ? "আপনার সব নোটিফিকেশন এক জায়গায়। যেটায় পেজ আছে, “খুলুন” চাপলে সেখানে যাবে।"
            : "All your notifications in one place. “Open” takes you to the related page when there is one."
        }
      />
      <NotificationsTable viewer={viewer} lang={lang} sp={sp} basePath="/dashboard/notifications" api="/api/notifications/human" types={types} />
    </div>
  );
}
