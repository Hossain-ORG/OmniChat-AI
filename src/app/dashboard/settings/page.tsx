import { requireWorkspace } from "@/lib/auth";
import { PageHeader } from "@/components/shared/page-header";
import { SettingsForm } from "@/components/merchant/settings-form";

export const metadata = { title: "Business settings" };

export default async function SettingsPage() {
  const { workspace } = await requireWorkspace();
  return (
    <div className="max-w-3xl animate-fade-up">
      <PageHeader eyebrow="Workspace" title="Business settings" description="This profile and these rules are exactly what the AI uses when talking to your customers." />
      <SettingsForm workspace={workspace} />
    </div>
  );
}
