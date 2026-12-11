import { requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getI18n } from "@/lib/i18n-server";
import { PageHeader } from "@/components/shared/page-header";
import { CreatorResourcesManager } from "@/components/merchant/creator-resources-manager";

export const metadata = { title: "Post Resources" };

export default async function CreatorResourcesPage() {
  const { workspace } = await requireWorkspace();
  const { lang } = await getI18n();
  const bn = lang === "bn";

  const resources = await prisma.creatorPostResource.findMany({
    where: { workspaceId: workspace.id },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow={bn ? "কনটেন্ট ক্রিয়েটর অটোমেশন" : "Content Creator Automation"}
        title={bn ? "পোস্ট রিসোর্স" : "Post Resources"}
        description={
          bn
            ? "প্রতিটি Facebook ও Instagram পোস্টের জন্য আলাদা লিংক, ছবি বা PDF সেট করুন — কমেন্ট করলেই ইনবক্সে চলে যাবে।"
            : "Set a link, image, or PDF for each Facebook & Instagram post to send automatically to commenters."
        }
      />

      <CreatorResourcesManager resources={resources} lang={lang} />
    </div>
  );
}
