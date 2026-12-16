import { canEditModule } from "@/lib/permissions";
import type { ChannelType, Prisma } from "@prisma/client";
import { requireModule } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { PageHeader } from "@/components/shared/page-header";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { CreatorResourcesManager } from "@/components/merchant/creator-resources-manager";
import { TABLE_PAGE_SIZE as PAGE_SIZE, parsePage } from "@/lib/pagination";

export const generateMetadata = pageTitle("Post Resources", "পোস্ট রিসোর্স");

export default async function CreatorResourcesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { workspace, access } = await requireModule("creator");
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const q = sp.q?.trim() || "";
  const channelFilter =
    sp.channel === "MESSENGER" || sp.channel === "INSTAGRAM" ? (sp.channel as ChannelType) : undefined;
  const statusFilter = sp.status === "ACTIVE" ? true : sp.status === "PAUSED" ? false : undefined;

  const { lang } = await getI18n();
  const bn = lang === "bn";

  const where: Prisma.CreatorPostResourceWhereInput = {
    workspaceId: workspace.id,
    ...(channelFilter ? { channelType: channelFilter } : {}),
    ...(statusFilter !== undefined ? { isActive: statusFilter } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { postCaption: { contains: q, mode: "insensitive" } },
            { messageText: { contains: q, mode: "insensitive" } },
            { keywords: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [resources, totalFiltered, totalAll, activeAll, sentAgg] = await Promise.all([
    prisma.creatorPostResource.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    prisma.creatorPostResource.count({ where }),
    prisma.creatorPostResource.count({ where: { workspaceId: workspace.id } }),
    prisma.creatorPostResource.count({ where: { workspaceId: workspace.id, isActive: true } }),
    prisma.creatorPostResource.aggregate({
      where: { workspaceId: workspace.id },
      _sum: { sentCount: true },
    }),
  ]);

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

      <CreatorResourcesManager
        readOnly={!canEditModule(access, "creator")}
        resources={resources}
        lang={lang}
        totalResources={totalAll}
        activeResources={activeAll}
        totalSentCount={sentAgg._sum.sentCount ?? 0}
        filtersNode={
          <UrlFilters
            lang={lang}
            searchKey="q"
            searchPlaceholder={bn ? "পোস্ট, মেসেজ বা কীওয়ার্ড খুঁজুন…" : "Search post, message, or keyword…"}
            filters={[
              {
                key: "channel",
                label: bn ? "চ্যানেল" : "Channel",
                options: [
                  { value: "MESSENGER", label: "Facebook" },
                  { value: "INSTAGRAM", label: "Instagram" },
                ],
              },
              {
                key: "status",
                label: bn ? "স্ট্যাটাস" : "Status",
                options: [
                  { value: "ACTIVE", label: bn ? "চালু" : "Active" },
                  { value: "PAUSED", label: bn ? "বন্ধ" : "Paused" },
                ],
              },
            ]}
          />
        }
      />

      {totalFiltered > PAGE_SIZE && (
        <Pagination
          total={totalFiltered}
          pageSize={PAGE_SIZE}
          page={page}
          lang={lang}
          basePath="/dashboard/creator-resources"
          params={{ q: q || undefined, channel: sp.channel, status: sp.status }}
        />
      )}
    </div>
  );
}
