"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BellRing,
  Bug,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  ImageIcon,
  Loader2,
  Megaphone,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Wrench,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { AnnouncementCategory } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { withTopLoader } from "@/components/shared/top-loader";
import { localDigits, type Lang } from "@/lib/i18n";
import {
  createAnnouncementAction,
  deleteAnnouncementAction,
  updateAnnouncementAction,
} from "@/server/actions/announcements";

export interface AdminAnnouncementRow {
  id: string;
  title: string;
  description: string;
  category: AnnouncementCategory;
  version: string | null;
  attachmentUrl: string | null;
  attachmentName: string | null;
  attachmentType: string | null;
  isPinned: boolean;
  isPublished: boolean;
  publishedAt: string;
  readCount: number;
}

const CATEGORY_META: Record<
  AnnouncementCategory,
  { bn: string; en: string; badge: "success" | "warning" | "destructive" | "info"; icon: typeof Sparkles }
> = {
  FEATURE: { bn: "নতুন ফিচার", en: "New Feature", badge: "success", icon: Sparkles },
  BUG_FIX: { bn: "বাগ ফিক্স", en: "Bug Fix", badge: "info", icon: Bug },
  MAINTENANCE: { bn: "সার্ভার মেইনটেন্যান্স", en: "Maintenance", badge: "warning", icon: Wrench },
  GENERAL: { bn: "সাধারণ ঘোষণা", en: "General", badge: "info", icon: Megaphone },
};

const PAGE_SIZE = 10;

export function AnnouncementsManager({
  announcements,
  totalWorkspaces,
  lang = "en",
}: {
  announcements: AdminAnnouncementRow[];
  totalWorkspaces: number;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<AdminAnnouncementRow | null>(null);
  const [publishTarget, setPublishTarget] = useState<AdminAnnouncementRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminAnnouncementRow | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [pending, startTransition] = useTransition();

  // Form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<AnnouncementCategory>("FEATURE");
  const [version, setVersion] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [attachmentName, setAttachmentName] = useState("");
  const [attachmentType, setAttachmentType] = useState<"" | "image" | "document">("");
  const [isPinned, setIsPinned] = useState(false);
  const [isPublished, setIsPublished] = useState(true);
  const [uploading, setUploading] = useState(false);

  const totalPages = Math.max(1, Math.ceil(announcements.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = announcements.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function openCreate() {
    setEditing(null);
    setTitle("");
    setDescription("");
    setCategory("FEATURE");
    setVersion("");
    setAttachmentUrl("");
    setAttachmentName("");
    setAttachmentType("");
    setIsPinned(false);
    setIsPublished(true);
    setEditorOpen(true);
  }

  function openEdit(row: AdminAnnouncementRow) {
    setEditing(row);
    setTitle(row.title);
    setDescription(row.description);
    setCategory(row.category);
    setVersion(row.version ?? "");
    setAttachmentUrl(row.attachmentUrl ?? "");
    setAttachmentName(row.attachmentName ?? "");
    setAttachmentType(
      row.attachmentType === "image" ? "image" : row.attachmentType === "document" ? "document" : "",
    );
    setIsPinned(row.isPinned);
    setIsPublished(row.isPublished);
    setEditorOpen(true);
  }

  async function handleFileUpload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("kind", "announcement");
      fd.append("nameHint", title || file.name);
      if (attachmentUrl && (!editing || attachmentUrl !== editing.attachmentUrl)) {
        fd.append("replaceUrl", attachmentUrl);
      }

      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        toast.error(data.error ?? (bn ? "ফাইল আপলোড ব্যর্থ হয়েছে" : "File upload failed"));
        return;
      }

      const isImage = file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|heic|heif)$/i.test(file.name);
      setAttachmentUrl(data.url);
      setAttachmentName(file.name);
      setAttachmentType(isImage ? "image" : "document");
      toast.success(bn ? "ফাইল যুক্ত হয়েছে" : "Attachment uploaded");
    } finally {
      setUploading(false);
    }
  }

  function removeAttachment() {
    if (attachmentUrl && (!editing || attachmentUrl !== editing.attachmentUrl)) {
      void fetch("/api/upload", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: attachmentUrl }),
      }).catch(() => undefined);
    }
    setAttachmentUrl("");
    setAttachmentName("");
    setAttachmentType("");
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      ...(editing ? { id: editing.id } : {}),
      title,
      description,
      category,
      version,
      attachmentUrl,
      attachmentName,
      attachmentType,
      isPinned,
      isPublished,
    };

    startTransition(async () => {
      const res = await withTopLoader(() =>
        editing ? updateAnnouncementAction(payload) : createAnnouncementAction(payload),
      );
      if (res.ok) {
        toast.success(res.message);
        setEditorOpen(false);
        router.refresh();
      } else {
        toast.error(res.message ?? (bn ? "সেভ করা যায়নি" : "Failed to save"));
      }
    });
  }

  function confirmPublish() {
    if (!publishTarget) return;
    const row = publishTarget;
    startTransition(async () => {
      const res = await withTopLoader(() =>
        updateAnnouncementAction({
          id: row.id,
          title: row.title,
          description: row.description,
          category: row.category,
          version: row.version ?? "",
          attachmentUrl: row.attachmentUrl ?? "",
          attachmentName: row.attachmentName ?? "",
          attachmentType: row.attachmentType === "image" || row.attachmentType === "document" ? row.attachmentType : "",
          isPinned: row.isPinned,
          isPublished: true,
        }),
      );
      if (res.ok) {
        toast.success(bn ? "অ্যানাউন্সমেন্ট প্রকাশ করা হয়েছে" : "Announcement published");
        setPublishTarget(null);
        router.refresh();
      } else {
        toast.error(res.message ?? (bn ? "প্রকাশ করা যায়নি" : "Failed to publish"));
      }
    });
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    startTransition(async () => {
      const res = await withTopLoader(() => deleteAnnouncementAction({ id: deleteTarget.id }));
      if (res.ok) {
        toast.success(res.message);
        setDeleteTarget(null);
        router.refresh();
      } else {
        toast.error(res.message ?? (bn ? "ডিলিট করা যায়নি" : "Failed to delete"));
      }
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <Badge variant="outline">
            {bn
              ? `মোট অ্যানাউন্সমেন্ট: ${localDigits(announcements.length, lang)}`
              : `Total: ${announcements.length}`}
          </Badge>
          <Badge variant="success">
            {bn
              ? `প্রকাশিত: ${localDigits(announcements.filter((a) => a.isPublished).length, lang)}`
              : `Published: ${announcements.filter((a) => a.isPublished).length}`}
          </Badge>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          {bn ? "নতুন অ্যানাউন্সমেন্ট" : "New announcement"}
        </Button>
      </div>

      {announcements.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-300">
              <Megaphone className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-white">
                {bn ? "এখনো কোনো অ্যানাউন্সমেন্ট নেই" : "No announcements yet"}
              </p>
              <p className="text-xs text-muted-foreground">
                {bn
                  ? "নতুন ফিচার, বাগ ফিক্স বা সার্ভার মেইনটেন্যান্সের খবর মার্চেন্টদের জানাতে একটি অ্যানাউন্সমেন্ট তৈরি করুন।"
                  : "Create an announcement to notify merchants about new features, bug fixes, or maintenance."}
              </p>
            </div>
            <Button size="sm" onClick={openCreate} className="mt-1 gap-1.5">
              <Plus className="h-4 w-4" />
              {bn ? "প্রথম অ্যানাউন্সমেন্ট লিখুন" : "Create first announcement"}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {paged.map((row) => {
            const meta = CATEGORY_META[row.category];
            const CatIcon = meta.icon;
            return (
              <Card key={row.id} className={row.isPinned ? "border-indigo-500/40 bg-indigo-500/[0.04]" : undefined}>
                <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={meta.badge} className="gap-1">
                        <CatIcon className="h-3 w-3" />
                        {bn ? meta.bn : meta.en}
                      </Badge>
                      {row.version && <Badge variant="outline">{row.version}</Badge>}
                      {row.isPinned && (
                        <Badge variant="outline" className="gap-1 border-amber-400/40 text-amber-300">
                          <Pin className="h-3 w-3" />
                          {bn ? "পিন করা" : "Pinned"}
                        </Badge>
                      )}
                      <Badge variant={row.isPublished ? "success" : "secondary"}>
                        {row.isPublished ? (bn ? "প্রকাশিত" : "Published") : bn ? "ড্রাফট" : "Draft"}
                      </Badge>
                    </div>

                    <h3 className="text-base font-semibold text-white">{row.title}</h3>
                    {(() => {
                      const isLong = row.description.length > 180 || row.description.split("\n").length > 3;
                      const expanded = Boolean(expandedIds[row.id]);
                      return (
                        <div className="space-y-1">
                          <p
                            className={`whitespace-pre-line text-sm text-slate-300 ${
                              isLong && !expanded ? "line-clamp-3" : ""
                            }`}
                          >
                            {row.description}
                          </p>
                          {isLong && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedIds((prev) => ({ ...prev, [row.id]: !prev[row.id] }))
                              }
                              className="text-xs font-medium text-sky-400 transition hover:text-sky-300"
                            >
                              {expanded
                                ? bn
                                  ? "সংক্ষেপে দেখুন"
                                  : "See less"
                                : bn
                                  ? "আরও দেখুন"
                                  : "See more"}
                            </button>
                          )}
                        </div>
                      );
                    })()}

                    {row.attachmentUrl && (
                      <div className="pt-1">
                        {row.attachmentType === "image" ? (
                          <button
                            type="button"
                            onClick={() => setPreviewUrl(row.attachmentUrl)}
                            className="group relative inline-flex overflow-hidden rounded-xl border border-white/10 bg-black/30"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={row.attachmentUrl}
                              alt={row.attachmentName ?? row.title}
                              className="h-24 w-40 object-cover transition-transform duration-200 group-hover:scale-105"
                            />
                            <span className="absolute bottom-1.5 right-1.5 flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] text-white">
                              <ImageIcon className="h-3 w-3" />
                              {bn ? "ছবি" : "Image"}
                            </span>
                          </button>
                        ) : (
                          <a
                            href={row.attachmentUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-sky-300 transition hover:bg-white/[0.08] hover:text-sky-200"
                          >
                            <FileText className="h-4 w-4 shrink-0" />
                            <span className="max-w-[240px] truncate">{row.attachmentName || (bn ? "ডকুমেন্ট দেখুন" : "View document")}</span>
                          </a>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="h-3.5 w-3.5" />
                        {new Date(row.publishedAt).toLocaleString(bn ? "bn-BD" : "en-US", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-300/90">
                        <Eye className="h-3.5 w-3.5" />
                        {bn
                          ? `দেখেছেন: ${localDigits(row.readCount, lang)} / ${localDigits(totalWorkspaces, lang)} শপ`
                          : `Read by ${row.readCount} / ${totalWorkspaces} shops`}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {!row.isPublished && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={pending}
                        className="gap-1.5"
                        onClick={() => setPublishTarget(row)}
                      >
                        <BellRing className="h-3.5 w-3.5" />
                        {bn ? "প্রকাশ করুন" : "Publish"}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => openEdit(row)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      {bn ? "এডিট" : "Edit"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-rose-400 hover:bg-rose-500/15 hover:text-rose-300"
                      onClick={() => setDeleteTarget(row)}
                      aria-label={bn ? "ডিলিট" : "Delete"}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span>
                {bn
                  ? `পৃষ্ঠা ${localDigits(safePage, lang)} / ${localDigits(totalPages, lang)}`
                  : `Page ${safePage} of ${totalPages}`}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="flex max-h-[90vh] max-w-xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
            <DialogTitle>
              {editing
                ? bn
                  ? "অ্যানাউন্সমেন্ট এডিট করুন"
                  : "Edit announcement"
                : bn
                  ? "নতুন অ্যানাউন্সমেন্ট প্রকাশ করুন"
                  : "Publish new announcement"}
            </DialogTitle>
            <DialogDescription>
              {bn
                ? "প্রকাশ করার সাথে সাথে সব মার্চেন্ট ড্যাশবোর্ডে নোটিফিকেশন ও সাইডবারে কাউন্ট দেখতে পাবে।"
                : "Published announcements notify all merchants and show an unread badge in their sidebar."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{bn ? "ক্যাটাগরি" : "Category"}</Label>
                <Select value={category} onValueChange={(v) => setCategory(v as AnnouncementCategory)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="FEATURE">{bn ? "নতুন ফিচার আপডেট" : "New Feature"}</SelectItem>
                    <SelectItem value="BUG_FIX">{bn ? "বাগ ফিক্স" : "Bug Fix"}</SelectItem>
                    <SelectItem value="MAINTENANCE">{bn ? "সার্ভার মেইনটেন্যান্স" : "Server Maintenance"}</SelectItem>
                    <SelectItem value="GENERAL">{bn ? "সাধারণ ঘোষণা" : "General Update"}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>{bn ? "ভার্সন / ট্যাগ (ঐচ্ছিক)" : "Version / Tag (optional)"}</Label>
                <Input
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  placeholder="e.g. v2.4.0"
                  maxLength={30}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>{bn ? "শিরোনাম" : "Title"}</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  bn
                    ? "যেমন: প্রোডাক্ট ভ্যারিয়েন্ট ও মাল্টি-ইমেজ সাপোর্ট চালু হয়েছে"
                    : "e.g. Multi-image & variant stock support is now live"
                }
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>{bn ? "বিস্তারিত বিবরণ" : "Description"}</Label>
              <Textarea
                rows={5}
                maxCount={5000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  bn
                    ? "নতুন কী কী যুক্ত হয়েছে, বা কী ঠিক করা হয়েছে, বা কখন সার্ভার মেইনটেন্যান্স হবে তা বিস্তারিত লিখুন..."
                    : "Describe what's new, what was fixed, or the scheduled maintenance window..."
                }
                required
              />
            </div>

            <div className="space-y-2">
              <Label>{bn ? "ছবি বা ডকুমেন্ট সংযুক্তি (ঐচ্ছিক)" : "Photo or document attachment (optional)"}</Label>
              {attachmentUrl ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {attachmentType === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={attachmentUrl} alt={attachmentName} className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-300">
                        <FileText className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-white">{attachmentName || "Attachment"}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {attachmentType === "image" ? (bn ? "ছবি সংযুক্ত" : "Image attached") : bn ? "ডকুমেন্ট সংযুক্ত" : "Document attached"}
                      </p>
                    </div>
                  </div>
                  <Button type="button" variant="ghost" size="icon" onClick={removeAttachment} className="text-rose-400 hover:bg-rose-500/15">
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-4 text-xs text-slate-300 transition hover:border-indigo-500/50 hover:bg-indigo-500/[0.04]">
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin text-indigo-400" /> : <Paperclip className="h-4 w-4 text-indigo-400" />}
                  <span>
                    {uploading
                      ? bn
                        ? "আপলোড হচ্ছে..."
                        : "Uploading..."
                      : bn
                        ? "ছবি (JPG/PNG/WebP) বা ডকুমেন্ট (PDF/DOC/XLSX) আপলোড করুন"
                        : "Upload photo (JPG/PNG/WebP) or document (PDF/DOC/XLSX)"}
                  </span>
                  <input
                    type="file"
                    accept="image/*,.pdf,.doc,.docx,.txt,.csv,.xlsx,.xls"
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => {
                      void handleFileUpload(e.target.files?.[0]);
                      e.currentTarget.value = "";
                    }}
                  />
                </label>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-2.5">
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-white">{bn ? "উপরে পিন করে রাখুন" : "Pin to top"}</p>
                  <p className="text-[11px] text-muted-foreground">{bn ? "সবার আগে দেখাবে" : "Highlight at the top"}</p>
                </div>
                <Switch checked={isPinned} onCheckedChange={setIsPinned} />
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-2.5">
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-white">{bn ? "এখনই প্রকাশ করুন" : "Publish now"}</p>
                  <p className="text-[11px] text-muted-foreground">{bn ? "বন্ধ রাখলে ড্রাফট থাকবে" : "Off = save as draft"}</p>
                </div>
                <Switch checked={isPublished} onCheckedChange={setIsPublished} />
              </div>
            </div>

            <DialogFooter className="border-t border-white/[0.08] pt-4">
              <Button type="button" variant="outline" onClick={() => setEditorOpen(false)} disabled={pending}>
                {bn ? "বাতিল" : "Cancel"}
              </Button>
              <Button type="submit" disabled={pending || uploading} className="gap-1.5">
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />}
                {editing ? (bn ? "আপডেট করুন" : "Save changes") : bn ? "প্রকাশ করুন" : "Publish"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Publish Confirm Modal */}
      <Dialog open={Boolean(publishTarget)} onOpenChange={(open) => !open && setPublishTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{bn ? "অ্যানাউন্সমেন্ট প্রকাশ করবেন?" : "Publish announcement?"}</DialogTitle>
            <DialogDescription>
              {bn
                ? `“${publishTarget?.title ?? ""}” প্রকাশ করলে সব মার্চেন্ট নোটিফিকেশন ও সাইডবারে কাউন্ট দেখতে পাবে।`
                : `Publishing “${publishTarget?.title ?? ""}” will notify all merchants and update their sidebar badge.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPublishTarget(null)} disabled={pending}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button type="button" onClick={confirmPublish} disabled={pending} className="gap-1.5">
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />}
              {bn ? "হ্যাঁ, প্রকাশ করুন" : "Yes, publish"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm Modal */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{bn ? "অ্যানাউন্সমেন্ট ডিলিট করবেন?" : "Delete announcement?"}</DialogTitle>
            <DialogDescription>
              {bn
                ? `“${deleteTarget?.title ?? ""}” স্থায়ীভাবে মুছে ফেলা হবে।`
                : `“${deleteTarget?.title ?? ""}” will be permanently deleted.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)} disabled={pending}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button type="button" variant="destructive" onClick={confirmDelete} disabled={pending}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {bn ? "হ্যাঁ, ডিলিট করুন" : "Yes, delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Image Preview Modal */}
      <Dialog open={Boolean(previewUrl)} onOpenChange={(open) => !open && setPreviewUrl(null)}>
        <DialogContent className="max-w-3xl p-4">
          {previewUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt="" className="max-h-[80vh] w-full rounded-xl object-contain" />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
