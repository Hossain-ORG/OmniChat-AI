import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getLang, pageTitle } from "@/lib/i18n-server";
import { PageHeader } from "@/components/shared/page-header";
import { AdminProfileCard } from "@/components/admin/admin-profile-card";
import { SupportSettingsForm } from "@/components/admin/support-settings-form";
import { PlanLimitsForm } from "@/components/admin/plan-limits-form";
import { FREE_PLAN_MAX_MODERATORS_DEFAULT } from "@/lib/permissions";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Support & Settings", "সাপোর্ট ও সেটিংস");

export default async function AdminSettingsPage() {
  const admin = await requireSuperAdmin();
  const [setting, lang] = await Promise.all([
    prisma.platformBillingSetting.findUnique({ where: { id: "default" } }),
    getLang(),
  ]);
  const bn = lang === "bn";

  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow={bn ? "সুপার অ্যাডমিন" : "Super Admin"}
        title={bn ? "সাপোর্ট ও সেটিংস" : "Support & settings"}
        description={
          bn
            ? "মার্চেন্টদের সাথে যোগাযোগের জন্য ফোন, WhatsApp, Telegram ও ইমেইল সেট করুন।"
            : "Configure your phone, WhatsApp, Telegram, and email so merchants can reach support."
        }
      />

      <AdminProfileCard
        lang={lang}
        initial={{
          name: admin.name,
          email: admin.email,
          image: admin.image,
          hasPassword: Boolean(admin.passwordHash),
        }}
      />

      <PlanLimitsForm lang={lang} freePlanMaxModerators={setting?.freePlanMaxModerators ?? FREE_PLAN_MAX_MODERATORS_DEFAULT} />

      <SupportSettingsForm
        lang={lang}
        initial={{
          supportPhone: setting?.supportPhone ?? "",
          whatsappNumber: setting?.whatsappNumber ?? "",
          telegramHandle: setting?.telegramHandle ?? "",
          supportEmail: setting?.supportEmail ?? "",
          facebookUrl: setting?.facebookUrl ?? "",
          youtubeUrl: setting?.youtubeUrl ?? "",
          supportNote: setting?.supportNote ?? "",
          supportAiPrompt: setting?.supportAiPrompt ?? "",
          announcementText: setting?.announcementText ?? "",
          announcementActive: setting?.announcementActive ?? false,
        }}
      />
    </div>
  );
}
