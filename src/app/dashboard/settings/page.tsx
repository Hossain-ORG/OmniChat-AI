import { requireWorkspace } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { PageHeader } from "@/components/shared/page-header";
import { SettingsForm } from "@/components/merchant/settings-form";

export const metadata = { title: "Business settings" };

export default async function SettingsPage() {
  const [{ workspace }, { lang }] = await Promise.all([requireWorkspace(), getI18n()]);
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
      <SettingsForm workspace={workspace} lang={lang} />
    </div>
  );
}
