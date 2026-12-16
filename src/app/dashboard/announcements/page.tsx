import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/auth";
import { getLang, pageTitle } from "@/lib/i18n-server";
import { PageHeader } from "@/components/shared/page-header";
import { AnnouncementsFeed } from "@/components/merchant/announcements-feed";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Announcements", "ঘোষণা");

export default async function DashboardAnnouncementsPage() {
  const [{ workspace }, lang] = await Promise.all([requireModule("announcements"), getLang()]);
  const bn = lang === "bn";

  const rows = await prisma.announcement.findMany({
    where: { isPublished: true },
    orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
    include: {
      reads: {
        where: { workspaceId: workspace.id },
        select: { id: true },
      },
    },
  });

  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow={bn ? "আপডেট ও ঘোষণা" : "Updates"}
        title={bn ? "অ্যানাউন্সমেন্ট" : "Announcements"}
        description={
          bn
            ? "নতুন ফিচার আপডেট, বাগ ফিক্স এবং সার্ভার মেইনটেন্যান্স সংক্রান্ত সব ঘোষণা।"
            : "Stay up to date with new features, bug fixes, and scheduled maintenance."
        }
      />

      <AnnouncementsFeed
        lang={lang}
        items={rows.map((r) => ({
          id: r.id,
          title: r.title,
          description: r.description,
          category: r.category,
          version: r.version,
          attachmentUrl: r.attachmentUrl,
          attachmentName: r.attachmentName,
          attachmentType: r.attachmentType,
          isPinned: r.isPinned,
          publishedAt: r.publishedAt.toISOString(),
          isUnread: r.reads.length === 0,
        }))}
      />
    </div>
  );
}
