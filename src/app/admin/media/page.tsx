import { CheckCircle2, HardDrive, Images, Trash2 } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getLang, pageTitle } from "@/lib/i18n-server";
import { localDigits, type Lang } from "@/lib/i18n";
import { formatNumber } from "@/lib/utils";
import { parsePage } from "@/lib/pagination";
import { buildMediaLibrary, isCloudinaryConfigured, type MediaItem, type MediaUsage } from "@/lib/media-library";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { MediaGallery, MediaRefreshButton, type MediaGalleryItem } from "@/components/admin/media-gallery";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Media library", "মিডিয়া লাইব্রেরি");

const PAGE_SIZE = 24;

function formatBytes(bytes: number, lang: Lang): string {
  const units = ["B", "KB", "MB", "GB"];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return localDigits(`${v >= 10 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`, lang);
}

function usageLabel(u: MediaUsage, bn: boolean): string {
  const key = `${u.table}.${u.column}`;
  if (u.table === "ENV") return bn ? `সার্ভার env (${u.column})` : `Server env (${u.column})`;
  switch (u.table) {
    case "Product":
      return bn ? "প্রোডাক্টের ছবি" : "Product image";
    case "Service":
      return bn ? "সার্ভিসের ছবি" : "Service image";
    case "Message":
      return bn ? "চ্যাট মেসেজ" : "Chat message";
    case "Announcement":
      return bn ? "নোটিশ / ঘোষণা" : "Announcement";
    case "CreatorPostResource":
      return bn ? "ক্রিয়েটর রিসোর্স" : "Creator resource";
    case "User":
      return bn ? "প্রোফাইল ছবি" : "Profile picture";
    case "Workspace":
      return u.column === "logoUrl" ? (bn ? "শপের লোগো" : "Shop logo") : key;
    case "SupportMessage":
      return bn ? "সাপোর্ট চ্যাট" : "Support chat";
    default:
      return key;
  }
}

function thumbUrl(item: MediaItem): string | null {
  if (item.resourceType !== "image") return null;
  return item.url.replace("/image/upload/", "/image/upload/c_fill,w_320,h_320,q_auto,f_auto/");
}

export default async function AdminMediaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireSuperAdmin();
  const [sp, lang] = await Promise.all([searchParams, getLang()]);
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);

  if (!isCloudinaryConfigured()) {
    return (
      <div className="animate-fade-up space-y-6">
        <PageHeader eyebrow={bn ? "সুপার অ্যাডমিন" : "Super Admin"} title={bn ? "মিডিয়া লাইব্রেরি" : "Media library"} />
        <EmptyState icon={<Images />} title={bn ? "Cloudinary কনফিগার করা নেই" : "Cloudinary is not configured"} />
      </div>
    );
  }

  let library: MediaItem[];
  try {
    library = await buildMediaLibrary();
  } catch (error) {
    return (
      <div className="animate-fade-up space-y-6">
        <PageHeader eyebrow={bn ? "সুপার অ্যাডমিন" : "Super Admin"} title={bn ? "মিডিয়া লাইব্রেরি" : "Media library"} />
        <EmptyState
          icon={<Images />}
          title={bn ? "Cloudinary থেকে তালিকা আনা যায়নি" : "Could not load files from Cloudinary"}
          description={error instanceof Error ? error.message : undefined}
        />
      </div>
    );
  }

  // Names for workspaces and the rows a file is used in.
  const wsIds = new Set<string>();
  const productIds = new Set<string>();
  const serviceIds = new Set<string>();
  const announcementIds = new Set<string>();
  for (const item of library) {
    if (item.workspaceId) wsIds.add(item.workspaceId);
    for (const u of item.usages) {
      if (u.workspaceId) wsIds.add(u.workspaceId);
      if (!u.rowId) continue;
      if (u.table === "Product") productIds.add(u.rowId);
      if (u.table === "Service") serviceIds.add(u.rowId);
      if (u.table === "Announcement") announcementIds.add(u.rowId);
    }
  }
  const [workspaces, products, services, announcements, allWorkspaces] = await Promise.all([
    prisma.workspace.findMany({ where: { id: { in: [...wsIds] } }, select: { id: true, name: true } }),
    prisma.product.findMany({ where: { id: { in: [...productIds] } }, select: { id: true, title: true } }),
    prisma.service.findMany({ where: { id: { in: [...serviceIds] } }, select: { id: true, title: true } }),
    prisma.announcement.findMany({ where: { id: { in: [...announcementIds] } }, select: { id: true, title: true } }),
    prisma.workspace.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const wsName = new Map(workspaces.map((w) => [w.id, w.name]));
  const rowTitle = new Map<string, string>([
    ...products.map((p) => [`Product:${p.id}`, p.title] as [string, string]),
    ...services.map((s) => [`Service:${s.id}`, s.title] as [string, string]),
    ...announcements.map((a) => [`Announcement:${a.id}`, a.title] as [string, string]),
  ]);

  // Filters
  const q = sp.q?.trim().toLowerCase() || "";
  const status = sp.status === "used" || sp.status === "unused" || sp.status === "new" ? sp.status : undefined;
  const type = sp.type === "image" || sp.type === "video" || sp.type === "raw" ? sp.type : undefined;
  const ws = sp.ws && sp.ws !== "ALL" ? sp.ws : undefined;

  const filtered = library.filter((i) => {
    const used = i.usages.length > 0;
    if (status === "used" && !used) return false;
    if (status === "unused" && (used || i.isNew)) return false;
    if (status === "new" && !(i.isNew && !used)) return false;
    if (type && i.resourceType !== type) return false;
    if (ws === "NONE" ? Boolean(i.workspaceId) : ws && i.workspaceId !== ws) return false;
    if (q) {
      const hay = [i.publicId, i.workspaceId ? wsName.get(i.workspaceId) : "", ...i.usages.map((u) => (u.rowId ? rowTitle.get(`${u.table}:${u.rowId}`) : ""))]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const page = Math.min(parsePage(sp.page), Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const toGalleryItem = (i: MediaItem): MediaGalleryItem => ({
    publicId: i.publicId,
    resourceType: i.resourceType,
    format: i.format,
    sizeText: formatBytes(i.bytes, lang),
    dimensions: i.width && i.height ? localDigits(`${i.width}×${i.height}`, lang) : null,
    createdAt: i.createdAt,
    url: i.url,
    thumbUrl: thumbUrl(i),
    workspaceId: i.workspaceId,
    workspaceName: i.workspaceId ? wsName.get(i.workspaceId) ?? null : null,
    isNew: i.isNew,
    deletable: i.usages.length === 0 && !i.isNew,
    usages: i.usages.map((u) => ({
      label: usageLabel(u, bn),
      detail: u.rowId ? rowTitle.get(`${u.table}:${u.rowId}`) ?? null : null,
      workspaceId: u.workspaceId,
      workspaceName: u.workspaceId ? wsName.get(u.workspaceId) ?? null : null,
    })),
  });

  const usedCount = library.filter((i) => i.usages.length > 0).length;
  const deletable = library.filter((i) => i.usages.length === 0 && !i.isNew);
  const totalBytes = library.reduce((s, i) => s + i.bytes, 0);
  const deletableBytes = deletable.reduce((s, i) => s + i.bytes, 0);
  const filteredDeletable = filtered.filter((i) => i.usages.length === 0 && !i.isNew).map((i) => ({ publicId: i.publicId, resourceType: i.resourceType }));

  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow={bn ? "সুপার অ্যাডমিন" : "Super Admin"}
        title={bn ? "মিডিয়া লাইব্রেরি" : "Media library"}
        description={
          bn
            ? "Cloudinary-তে আপলোড হওয়া সব ফাইল, কোনটা কোন মার্চেন্টের কোথায় ব্যবহার হচ্ছে। ব্যবহৃত ফাইল ডিলিট করা যায় না; ডিলিটের আগে পুরো ডাটাবেস আবার চেক করা হয়।"
            : "Every file uploaded to Cloudinary and where each merchant uses it. Files in use cannot be deleted; the whole database is re-checked before every delete."
        }
        actions={<MediaRefreshButton lang={lang} />}
      />

      <StatGrid cols={4}>
        <StatCard label={bn ? "মোট ফাইল" : "Total files"} value={n(library.length)} hint={formatBytes(totalBytes, lang)} icon={<Images />} tone="brand" />
        <StatCard label={bn ? "ব্যবহৃত" : "In use"} value={n(usedCount)} hint={bn ? "ডিলিট করা যাবে না" : "Protected from delete"} icon={<CheckCircle2 />} tone="emerald" />
        <StatCard
          label={bn ? "অব্যবহৃত" : "Unused"}
          value={n(deletable.length)}
          hint={bn ? `${formatBytes(deletableBytes, lang)} খালি করা যাবে` : `${formatBytes(deletableBytes, lang)} can be freed`}
          icon={<Trash2 />}
          tone={deletable.length > 0 ? "amber" : "emerald"}
        />
        <StatCard
          label={bn ? "নতুন (২৪ ঘণ্টা)" : "New (24 h)"}
          value={n(library.filter((i) => i.isNew && i.usages.length === 0).length)}
          hint={bn ? "সেভ হওয়ার অপেক্ষায় হতে পারে" : "May be awaiting save"}
          icon={<HardDrive />}
          tone="violet"
        />
      </StatGrid>

      <UrlFilters
        lang={lang}
        searchKey="q"
        searchPlaceholder={bn ? "ফাইলের নাম, শপ বা প্রোডাক্ট খুঁজুন…" : "Search file, shop or product…"}
        filters={[
          {
            key: "status",
            label: bn ? "অবস্থা" : "Status",
            options: [
              { value: "used", label: bn ? "ব্যবহৃত" : "In use" },
              { value: "unused", label: bn ? "অব্যবহৃত" : "Unused" },
              { value: "new", label: bn ? "নতুন (২৪ ঘণ্টা)" : "New (24 h)" },
            ],
          },
          {
            key: "type",
            label: bn ? "ধরন" : "Type",
            options: [
              { value: "image", label: bn ? "ছবি" : "Image" },
              { value: "video", label: bn ? "অডিও / ভিডিও" : "Audio / video" },
              { value: "raw", label: bn ? "ডকুমেন্ট" : "Document" },
            ],
          },
          {
            key: "ws",
            label: bn ? "মার্চেন্ট" : "Merchant",
            options: [
              ...allWorkspaces.map((w) => ({ value: w.id, label: w.name })),
              { value: "NONE", label: bn ? "প্ল্যাটফর্ম / অন্যান্য" : "Platform / other" },
            ],
          },
        ]}
      />

      {filtered.length === 0 ? (
        <EmptyState icon={<Images />} title={bn ? "কোনো ফাইল পাওয়া যায়নি" : "No files found"} />
      ) : (
        <MediaGallery
          items={pageItems.map(toGalleryItem)}
          filteredDeletable={filteredDeletable}
          lang={lang}
          footer={
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={filtered.length}
              basePath="/admin/media"
              params={{ q: sp.q || undefined, status, type, ws }}
              lang={lang}
            />
          }
        />
      )}
    </div>
  );
}
