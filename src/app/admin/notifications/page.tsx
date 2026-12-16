import { requireSuperAdmin } from "@/lib/auth";
import { getLang, pageTitle } from "@/lib/i18n-server";
import { PageHeader } from "@/components/shared/page-header";
import { NotificationsTable } from "@/components/shared/notifications-table";
import { ADMIN_NOTIFICATION_TYPES } from "@/components/shared/notification-meta";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Notifications", "নোটিফিকেশন");

/** Every super admin notification: top-up requests, support chats, renewals and AI key problems. */
export default async function AdminNotificationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [admin, lang, sp] = await Promise.all([requireSuperAdmin(), getLang(), searchParams]);
  const bn = lang === "bn";
  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow={bn ? "সুপার অ্যাডমিন" : "Super Admin"}
        title={bn ? "নোটিফিকেশন" : "Notifications"}
        description={
          bn
            ? "টপ-আপ রিকোয়েস্ট, সাপোর্ট, রিনিউ ও AI key-এর সব নোটিফিকেশন। “খুলুন” চাপলে সংশ্লিষ্ট পেজে যাবে।"
            : "Top-up requests, support, renewals and AI key alerts. “Open” takes you to the related page."
        }
      />
      <NotificationsTable
        viewer={{ kind: "admin", userId: admin.id }}
        lang={lang}
        sp={sp}
        basePath="/admin/notifications"
        api="/api/admin/notifications"
        types={ADMIN_NOTIFICATION_TYPES}
      />
    </div>
  );
}
