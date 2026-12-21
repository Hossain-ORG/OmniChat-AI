import { redirect } from "next/navigation";
import { requireModule } from "@/lib/auth";
import { canEditModule } from "@/lib/permissions";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { PageHeader } from "@/components/shared/page-header";
import { SettingsForm } from "@/components/merchant/settings-form";

export const generateMetadata = pageTitle("Business settings", "ব্যবসার সেটিংস");

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  // Notification settings are per member and live on the Account page.
  if ((await searchParams).tab === "notifications") redirect("/dashboard/account?tab=notifications");
  const [{ workspace, role, access }, { lang }] = await Promise.all([requireModule("settings"), getI18n()]);
  const bn = lang === "bn";
  const isCreator = workspace.businessType === "CONTENT_CREATOR";

  return (
    <div className="max-w-4xl animate-fade-up space-y-5">
      <PageHeader
        eyebrow={bn ? "ওয়ার্কস্পেস" : "Workspace"}
        title={isCreator ? (bn ? "ক্রিয়েটর সেটিংস" : "Creator settings") : bn ? "বিজনেস সেটিংস" : "Business settings"}
        description={
          isCreator
            ? bn
              ? "এই প্রোফাইল ও নিয়মগুলো দেখেই AI আপনার ফলোয়ারদের সাথে কথা বলবে।"
              : "This profile and these rules are what the AI uses when talking to your followers."
            : bn
              ? "এই প্রোফাইল ও নিয়মগুলো দেখেই AI আপনার কাস্টমারদের সাথে কথা বলবে।"
              : "This profile and these rules are exactly what the AI uses when talking to your customers."
        }
      />
      <SettingsForm
        workspace={workspace}
        lang={lang}
        canChangeBusinessType={role === "OWNER"}
        readOnly={!canEditModule(access, "settings")}
      />
    </div>
  );
}
