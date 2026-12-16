import { prisma } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/auth";
import { getLang, pageTitle } from "@/lib/i18n-server";
import { PageHeader } from "@/components/shared/page-header";
import { AnnouncementsManager } from "@/components/admin/announcements-manager";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Announcements", "ঘোষণা");

export default async function AdminAnnouncementsPage() {
  await requireSuperAdmin();
  const [lang, rows, totalWorkspaces] = await Promise.all([
    getLang(),
    prisma.announcement.findMany({
      orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
      include: { _count: { select: { reads: true } } },
    }),
    prisma.workspace.count(),
  ]);

  const bn = lang === "bn";

  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow={bn ? "প্ল্যাটফর্ম" : "Platform"}
        title={bn ? "অ্যানাউন্সমেন্ট ও আপডেট" : "Announcements & Updates"}
        description={
          bn
            ? "নতুন ফিচার, বাগ ফিক্স বা সার্ভার মেইনটেন্যান্স সম্পর্কে সব মার্চেন্টকে জানান।"
            : "Broadcast new features, bug fixes, and maintenance notices to all merchants."
        }
      />
      <AnnouncementsManager
        lang={lang}
        totalWorkspaces={totalWorkspaces}
        announcements={rows.map((r) => ({
          id: r.id,
          title: r.title,
          description: r.description,
          category: r.category,
          version: r.version,
          attachmentUrl: r.attachmentUrl,
          attachmentName: r.attachmentName,
          attachmentType: r.attachmentType,
          isPinned: r.isPinned,
          isPublished: r.isPublished,
          publishedAt: r.publishedAt.toISOString(),
          readCount: r._count.reads,
        }))}
      />
    </div>
  );
}
