"use client";

import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  ExternalLink,
  Eye,
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import type { ChannelType, CreatorPostResource, CreatorTriggerMode } from "@prisma/client";
import { toast } from "@/lib/toast";
import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { EmptyState } from "@/components/shared/empty-state";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { withTopLoader } from "@/components/shared/top-loader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { localDigits, type Lang } from "@/lib/i18n";
import type { MetaChannelPost } from "@/lib/meta";
import { cn, formatNumber } from "@/lib/utils";
import {
  createCreatorResourceAction,
  deleteCreatorResourceAction,
  toggleCreatorResourceAction,
  updateCreatorResourceAction,
} from "@/server/actions/creator-resources";

const MAX_DOC_BYTES = 5 * 1024 * 1024;
const MAX_IMG_BYTES = 10 * 1024 * 1024;

export function CreatorResourcesManager({
  resources,
  lang,
  totalResources,
  activeResources,
  totalSentCount,
  filtersNode,
  readOnly = false,
}: {
  resources: CreatorPostResource[];
  lang: Lang;
  totalResources?: number;
  activeResources?: number;
  totalSentCount?: number;
  filtersNode?: ReactNode;
  /** View-only creator access: list and details only. */
  readOnly?: boolean;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const n = (v: number) => localDigits(formatNumber(v), lang);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CreatorPostResource | null>(null);
  const [viewing, setViewing] = useState<CreatorPostResource | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<CreatorPostResource | null>(null);
  const [confirmRemoveFileOpen, setConfirmRemoveFileOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{ url: string; name: string; type: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Post picker state
  const [posts, setPosts] = useState<MetaChannelPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [loadedPosts, setLoadedPosts] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [postSearch, setPostSearch] = useState("");

  // Form fields
  const [selectedPosts, setSelectedPosts] = useState<MetaChannelPost[]>([]);
  const [postId, setPostId] = useState("");
  const [channelType, setChannelType] = useState<"MESSENGER" | "INSTAGRAM">("MESSENGER");
  const [postPermalink, setPostPermalink] = useState("");
  const [postCaption, setPostCaption] = useState("");
  const [postImageUrl, setPostImageUrl] = useState("");
  const [title, setTitle] = useState("");
  const [messageText, setMessageText] = useState("");
  const [resourceUrl, setResourceUrl] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileType, setFileType] = useState<"image" | "document" | "">("");
  const [sendToInbox, setSendToInbox] = useState(true);
  const [triggerMode, setTriggerMode] = useState<CreatorTriggerMode>("AI_INTENT");
  const [keywords, setKeywords] = useState("");
  const [publicReplyText, setPublicReplyText] = useState("");
  const [aiFollowupEnabled, setAiFollowupEnabled] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);

  async function loadPosts(force = false) {
    if (loadingPosts || (loadedPosts && !force)) return;
    setLoadingPosts(true);
    try {
      const res = await fetch("/api/meta/posts", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { posts: MetaChannelPost[] };
      setPosts(data.posts ?? []);
      setLoadedPosts(true);
    } finally {
      setLoadingPosts(false);
    }
  }

  useEffect(() => {
    if (dialogOpen) {
      void loadPosts(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialogOpen]);

  function openCreate() {
    setEditing(null);
    setSelectedPosts([]);
    setPostId("");
    setChannelType("MESSENGER");
    setPostPermalink("");
    setPostCaption("");
    setPostImageUrl("");
    setTitle("");
    setMessageText(bn ? "হ্যালো! আপনার চাওয়া রিসোর্সটি নিচে দেওয়া হলো 👇" : "Hello! Here is the resource you requested 👇");
    setResourceUrl("");
    setFileUrl("");
    setFileName("");
    setFileType("");
    setSendToInbox(true);
    setTriggerMode("AI_INTENT");
    setKeywords("link, pdf, resource");
    setPublicReplyText("");
    setAiFollowupEnabled(true);
    setPickerOpen(true);
    setDialogOpen(true);
  }

  function openEdit(r: CreatorPostResource) {
    setEditing(r);
    setSelectedPosts([]);
    setPostId(r.postId);
    setChannelType(r.channelType === "INSTAGRAM" ? "INSTAGRAM" : "MESSENGER");
    setPostPermalink(r.postPermalink ?? "");
    setPostCaption(r.postCaption ?? "");
    setPostImageUrl(r.postImageUrl ?? "");
    setTitle(r.title);
    setMessageText(r.messageText);
    setResourceUrl(r.resourceUrl ?? "");
    setFileUrl(r.fileUrl ?? "");
    setFileName(r.fileName ?? "");
    setFileType((r.fileType as "image" | "document" | "") ?? "");
    setSendToInbox(r.sendToInbox);
    setTriggerMode(r.triggerMode);
    setKeywords(r.keywords ?? "");
    setPublicReplyText(r.publicReplyText ?? "");
    setAiFollowupEnabled(r.aiFollowupEnabled);
    setPickerOpen(false);
    setDialogOpen(true);
  }

  function handleTogglePost(p: MetaChannelPost) {
    setSelectedPosts((prev) => {
      const exists = prev.some((item) => item.id === p.id);
      const next = exists ? prev.filter((item) => item.id !== p.id) : [...prev, p];
      if (!title.trim() && next.length === 1 && next[0].caption) {
        setTitle(next[0].caption.slice(0, 60));
      }
      return next;
    });
  }

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const isImg = file.type.startsWith("image/");
    if (!isImg && file.size > MAX_DOC_BYTES) {
      toast.error(bn ? "PDF / ডকুমেন্ট সর্বোচ্চ ৫ MB হতে পারবে।" : "PDF / Document must be 5 MB or less.");
      return;
    }
    if (isImg && file.size > MAX_IMG_BYTES) {
      toast.error(bn ? "ছবির সাইজ ১০ MB-এর কম হতে হবে।" : "Image must be under 10 MB.");
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file, file.name);
      fd.append("kind", isImg ? "creator_image" : "creator_doc");
      if (title.trim()) fd.append("nameHint", title.trim());
      if (fileUrl) fd.append("replaceUrl", fileUrl);

      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error ?? "Upload failed");
      }
      setFileUrl(data.url);
      setFileName(file.name);
      setFileType(isImg ? "image" : "document");
      toast.success(bn ? "ফাইল আপলোড হয়েছে!" : "File uploaded!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : bn ? "আপলোড করা যায়নি" : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleSave() {
    if (!editing && selectedPosts.length === 0) {
      toast.error(bn ? "কমপক্ষে একটি পোস্ট সিলেক্ট করুন" : "Please select at least one post");
      return;
    }
    if (editing && !postId.trim()) {
      toast.error(bn ? "একটি পোস্ট সিলেক্ট করুন" : "Please select a post");
      return;
    }
    if (!messageText.trim()) {
      toast.error(bn ? "ইনবক্স মেসেজ লিখুন" : "Please enter an inbox message");
      return;
    }

    setSaving(true);
    try {
      const common = {
        title: title.trim(),
        messageText: messageText.trim(),
        resourceUrl: resourceUrl.trim(),
        fileUrl,
        fileName,
        fileType,
        sendToInbox,
        triggerMode,
        keywords: keywords.trim(),
        publicReplyText: publicReplyText.trim(),
        aiFollowupEnabled,
        isActive: editing ? editing.isActive : true,
      };
      const res = await withTopLoader(() =>
        editing
          ? updateCreatorResourceAction({
              ...common,
              id: editing.id,
              postId: postId.trim(),
              channelType,
              postPermalink,
              postCaption,
              postImageUrl,
            })
          : createCreatorResourceAction({
              ...common,
              posts: selectedPosts.map((p) => ({
                postId: p.id,
                channelType: p.platform === "INSTAGRAM" ? "INSTAGRAM" : "MESSENGER",
                postPermalink: p.permalink,
                postCaption: p.caption,
                postImageUrl: p.imageUrl ?? "",
              })),
            }),
      );
      if (res.ok) {
        toast.success(res.message);
        setDialogOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(r: CreatorPostResource, next: boolean) {
    const res = await withTopLoader(() => toggleCreatorResourceAction({ id: r.id, isActive: next }));
    if (res.ok) {
      toast.success(res.message);
      router.refresh();
    } else {
      toast.error(res.message);
    }
  }

  async function handleDelete() {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      const res = await withTopLoader(() => deleteCreatorResourceAction({ id: confirmDelete.id }));
      if (res.ok) {
        toast.success(res.message);
        setConfirmDelete(null);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    } finally {
      setDeleting(false);
    }
  }

  const activeCount = activeResources ?? resources.filter((r) => r.isActive).length;
  const totalSent = totalSentCount ?? resources.reduce((acc, r) => acc + r.sentCount, 0);
  const totalCount = totalResources ?? resources.length;

  const filteredPosts = posts.filter((p) => {
    const q = postSearch.trim().toLowerCase();
    if (!q) return true;
    return p.caption.toLowerCase().includes(q) || p.channelName.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StatGrid cols={3} className="flex-1">
          <StatCard label={bn ? "মোট পোস্ট রিসোর্স" : "Total Post Resources"} value={n(totalCount)} icon={<Sparkles />} tone="brand" />
          <StatCard label={bn ? "সক্রিয় অটোমেশন" : "Active Automations"} value={n(activeCount)} icon={<Check />} tone="emerald" />
          <StatCard label={bn ? "পাঠানো হয়েছে" : "Resources Sent"} value={n(totalSent)} icon={<Link2 />} tone="amber" />
        </StatGrid>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1">{filtersNode}</div>
        {!readOnly && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            {bn ? "নতুন পোস্ট রিসোর্স যোগ করুন" : "Add post resource"}
          </Button>
        )}
      </div>

      {resources.length === 0 ? (
        <EmptyState
          icon={<Sparkles />}
          title={bn ? "এখনো কোনো পোস্ট রিসোর্স যোগ করা হয়নি" : "No post resources yet"}
          description={
            bn
              ? "আপনার Facebook বা Instagram পোস্টের সাথে লিংক, ছবি বা PDF যুক্ত করুন — কমেন্ট করলেই অটো ইনবক্সে চলে যাবে।"
              : "Attach links, images, or PDFs to specific Facebook or Instagram posts to send automatically when followers comment."
          }
          action={
            readOnly ? undefined : <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              {bn ? "প্রথম রিসোর্স তৈরি করুন" : "Create first resource"}
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3">
          {resources.map((r) => (
            <Card key={r.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  {r.postImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.postImageUrl} alt="" className="h-14 w-14 shrink-0 rounded-xl border border-white/10 object-cover" />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                      {r.channelType === "INSTAGRAM" ? (
                        <InstagramIcon className="h-6 w-6 text-pink-400" />
                      ) : (
                        <FacebookIcon className="h-6 w-6 text-sky-400" />
                      )}
                    </div>
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-white">{r.title}</p>
                      <Badge variant={r.isActive ? "success" : "muted"}>
                        {r.isActive ? (bn ? "চালু" : "Active") : bn ? "বন্ধ" : "Paused"}
                      </Badge>
                      <Badge variant="outline">
                        {r.channelType === "INSTAGRAM" ? "Instagram" : "Facebook"}
                      </Badge>
                      {!r.sendToInbox && (
                        <Badge variant="warning">{bn ? "শুধু কমেন্ট রিপ্লাই" : "Public reply only"}</Badge>
                      )}
                    </div>
                    {r.postCaption && (
                      <p className="line-clamp-1 text-xs text-muted-foreground">{r.postCaption}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs text-slate-300">
                      <span>
                        {bn ? "পাঠানো হয়েছে:" : "Sent:"} <strong>{n(r.sentCount)}</strong>
                      </span>
                      {r.resourceUrl && (
                        <a
                          href={r.resourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-300 hover:underline"
                        >
                          <Link2 className="h-3 w-3" /> {bn ? "লিংক" : "Link"} <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {r.fileUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDoc({
                              url: r.fileUrl!,
                              name: r.fileName || (bn ? "ডকুমেন্ট" : "Document"),
                              type: r.fileType || "document",
                            })
                          }
                          className="inline-flex items-center gap-1 text-emerald-300 hover:underline"
                        >
                          {r.fileType === "image" ? <ImageIcon className="h-3 w-3" /> : <FileText className="h-3 w-3" />}
                          {r.fileType === "image" ? (bn ? "ছবি" : "Image") : bn ? "ডকুমেন্ট" : "Document"}
                        </button>
                      )}
                      <span className="text-muted-foreground">
                        {r.triggerMode === "AI_INTENT"
                          ? bn ? "ট্রিগার: AI সিদ্ধান্ত" : "Trigger: AI Intent"
                          : r.triggerMode === "KEYWORDS"
                            ? bn ? `কীওয়ার্ড: ${r.keywords || "-"}` : `Keywords: ${r.keywords || "-"}`
                            : bn ? "সব কমেন্টে" : "All comments"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Switch checked={r.isActive} disabled={readOnly} onCheckedChange={(v) => void handleToggle(r, v)} />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="text-sky-300 hover:bg-sky-500/15 hover:text-sky-200"
                    onClick={() => setViewing(r)}
                    aria-label={bn ? "বিস্তারিত দেখুন" : "View"}
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                  {!readOnly && (
                    <>
                  <Button type="button" variant="ghost" size="icon" onClick={() => openEdit(r)} aria-label="Edit">
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
                    onClick={() => setConfirmDelete(r)}
                    aria-label="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                    </>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
            <DialogTitle>
              {editing
                ? bn ? "পোস্ট রিসোর্স এডিট করুন" : "Edit post resource"
                : bn ? "নতুন পোস্ট রিসোর্স যুক্ত করুন" : "Add post resource"}
            </DialogTitle>
            <DialogDescription>
              {bn
                ? "একটি পোস্ট সিলেক্ট করে রিসোর্স দিন। রুল-বেসড রিসোর্স পাঠালে কোনো ক্রেডিট কাটবে না; শুধু AI ব্যবহার করলে ক্রেডিট কাটবে।"
                : "Pick a post and attach a resource. Rule-based delivery uses 0 credits; credits only apply when AI replies."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {/* Post Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label>{bn ? "পোস্ট সিলেক্ট করুন" : "Select Facebook / Instagram post"}</Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => void loadPosts(true)}
                  disabled={loadingPosts}
                >
                  <RefreshCw className={cn("h-3 w-3", loadingPosts && "animate-spin")} />
                  {bn ? "রিফ্রেশ" : "Refresh"}
                </Button>
              </div>

              <button
                type="button"
                disabled={Boolean(editing)}
                onClick={() => setPickerOpen((o) => !o)}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-input bg-white/[0.03] px-3 py-2 text-left text-sm disabled:opacity-60"
              >
                <span className="truncate">
                  {editing
                    ? postCaption || postId
                    : selectedPosts.length > 0
                      ? bn
                        ? `${localDigits(selectedPosts.length, lang)}টি পোস্ট সিলেক্ট করা হয়েছে`
                        : `${selectedPosts.length} post(s) selected`
                      : bn
                        ? "আপনার পেজ থেকে এক বা একাধিক পোস্ট বেছে নিন…"
                        : "Choose one or more posts from your page…"}
                </span>
                <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", pickerOpen && "rotate-180")} />
              </button>

              {pickerOpen && !editing && (
                <div className="rounded-xl border border-white/10 bg-[#0d111d] p-2 shadow-xl">
                  <div className="relative mb-2">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={postSearch}
                      onChange={(e) => setPostSearch(e.target.value)}
                      placeholder={bn ? "পোস্ট খুঁজুন…" : "Search posts…"}
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                  <div className="max-h-48 space-y-1 overflow-y-auto">
                    {loadingPosts ? (
                      <div className="flex items-center justify-center py-4 text-xs text-muted-foreground">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        {bn ? "পোস্ট লোড হচ্ছে…" : "Loading posts…"}
                      </div>
                    ) : filteredPosts.length === 0 ? (
                      <p className="py-4 text-center text-xs text-muted-foreground">
                        {bn ? "কোনো পোস্ট পাওয়া যায়নি। আগে চ্যানেল কানেক্ট করুন।" : "No posts found. Connect a channel first."}
                      </p>
                    ) : (
                      filteredPosts.map((p) => {
                        const isPicked = selectedPosts.some((item) => item.id === p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleTogglePost(p)}
                            className={cn(
                              "flex w-full items-center gap-2.5 rounded-lg p-2 text-left text-xs transition-colors hover:bg-white/[0.06]",
                              isPicked && "bg-indigo-500/20",
                            )}
                          >
                            <span
                              className={cn(
                                "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                                isPicked ? "border-indigo-400 bg-indigo-500 text-white" : "border-white/25",
                              )}
                            >
                              {isPicked && <Check className="h-3 w-3" />}
                            </span>
                            {p.imageUrl && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={p.imageUrl} alt="" className="h-9 w-9 shrink-0 rounded object-cover" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-medium text-white">{p.caption || p.id}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {p.platform === "INSTAGRAM" ? "Instagram" : "Facebook"} · {p.channelName}
                              </p>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <div>
                <p className="text-sm font-medium text-white">
                  {bn ? "কমেন্ট করলে ইনবক্সে মেসেজ/রিসোর্স পাঠান" : "Send message/resource to inbox"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {bn
                    ? "বন্ধ থাকলে শুধু কমেন্টের নিচে রিপ্লাই যাবে, ইনবক্সে মেসেজ যাবে না।"
                    : "When off, only public comment replies are sent (no inbox DM)."}
                </p>
              </div>
              <Switch checked={sendToInbox} onCheckedChange={setSendToInbox} />
            </div>

            {sendToInbox && (
              <>
                <div className="space-y-1.5">
                  <Label>{bn ? "কখন ইনবক্সে রিসোর্স পাঠাবে?" : "Who receives the inbox resource?"}</Label>
                  <Select value={triggerMode} onValueChange={(v) => setTriggerMode(v as CreatorTriggerMode)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="AI_INTENT">
                        {bn ? "AI কমেন্ট পড়ে বুঝে পাঠাবে" : "AI decides from comment intent"}
                      </SelectItem>
                      <SelectItem value="KEYWORDS">
                        {bn ? "নির্দিষ্ট কীওয়ার্ড মিললে" : "Specific keywords only"}
                      </SelectItem>
                      <SelectItem value="ALL">
                        {bn ? "সব কমেন্টেই পাঠাবে" : "Every comment"}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {triggerMode === "KEYWORDS" && (
                  <div className="space-y-1.5">
                    <Label>{bn ? "কীওয়ার্ড (কমা দিয়ে লিখুন)" : "Trigger keywords (comma separated)"}</Label>
                    <Input
                      value={keywords}
                      onChange={(e) => setKeywords(e.target.value)}
                      placeholder="link, pdf, guide, send, দিন"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label>{bn ? "ইনবক্স মেসেজ" : "Inbox message"}</Label>
                  <Textarea
                    rows={3}
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    placeholder={bn ? "ইনবক্সে যে লেখাটি যাবে তা লিখুন…" : "Write the message to send in DM…"}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="min-w-0 space-y-1.5">
                    <Label>{bn ? "রিসোর্স লিংক" : "Resource link"}</Label>
                    <Input
                      value={resourceUrl}
                      onChange={(e) => setResourceUrl(e.target.value)}
                      placeholder="https://drive.google.com/..."
                    />
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    <Label>{bn ? "ডকুমেন্ট" : "Document"}</Label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.txt"
                      className="hidden"
                      onChange={handleFileUpload}
                    />
                    {fileUrl ? (
                      <div className="flex h-10 items-center justify-between gap-2 rounded-lg border border-input bg-white/[0.03] px-3 text-xs shadow-soft">
                        <span className="min-w-0 flex-1 truncate text-emerald-300">
                          {fileName || (fileType === "image" ? "Image" : "Document")}
                        </span>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveFileOpen(true)}
                          className="shrink-0 text-rose-400 hover:text-rose-300"
                          aria-label={bn ? "ডকুমেন্ট সরান" : "Remove document"}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10 w-full justify-start gap-2 text-xs"
                        disabled={uploading}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                        {bn ? "ডকুমেন্ট আপলোড করুন" : "Upload document"}
                      </Button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          <DialogFooter className="shrink-0 border-t border-white/[0.08] px-6 py-4">
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button type="button" onClick={handleSave} disabled={saving || uploading}>
              {saving && <Loader2 className="animate-spin" />}
              {editing ? (bn ? "আপডেট করুন" : "Save changes") : bn ? "সেভ করুন" : "Save resource"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm Modal */}
      <Dialog open={confirmDelete !== null} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{bn ? "পোস্ট রিসোর্স মুছে ফেলবেন?" : "Delete post resource?"}</DialogTitle>
            <DialogDescription>
              {confirmDelete
                ? bn
                  ? `"${confirmDelete.title}" মুছে ফেললে এই পোস্টে আর অটো রিসোর্স যাবে না।`
                  : `Deleting "${confirmDelete.title}" will stop automatic resource delivery on this post.`
                : null}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmDelete(null)} disabled={deleting}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button type="button" variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting && <Loader2 className="animate-spin" />}
              {bn ? "মুছে ফেলুন" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remove Document Confirm Modal */}
      <Dialog open={confirmRemoveFileOpen} onOpenChange={setConfirmRemoveFileOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{bn ? "ডকুমেন্ট সরিয়ে ফেলবেন?" : "Remove document?"}</DialogTitle>
            <DialogDescription>
              {bn
                ? "আপলোড করা ডকুমেন্ট/ছবিটি এই পোস্ট রিসোর্স থেকে সরানো হবে।"
                : "The uploaded document or image will be removed from this post resource."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmRemoveFileOpen(false)}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setFileUrl("");
                setFileName("");
                setFileType("");
                setConfirmRemoveFileOpen(false);
              }}
            >
              {bn ? "হ্যাঁ, সরান" : "Remove"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Resource Details Modal */}
      <Dialog open={viewing !== null} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{viewing?.title}</DialogTitle>
            <DialogDescription>
              {viewing
                ? `${viewing.channelType === "INSTAGRAM" ? "Instagram" : "Facebook"} · ${
                    viewing.sendToInbox
                      ? bn ? "ইনবক্সে রিসোর্স পাঠায়" : "Sends resource to inbox"
                      : bn ? "শুধু কমেন্ট রিপ্লাই" : "Public reply only"
                  }`
                : null}
            </DialogDescription>
          </DialogHeader>

          {viewing && (
            <div className="space-y-3 py-1 text-sm">
              {viewing.postCaption && (
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                  <p className="text-[11px] text-muted-foreground">{bn ? "পোস্টের ক্যাপশন" : "Post caption"}</p>
                  <p className="mt-1 whitespace-pre-line text-xs text-slate-200">{viewing.postCaption}</p>
                  {viewing.postPermalink && (
                    <a
                      href={viewing.postPermalink}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-xs text-indigo-300 hover:underline"
                    >
                      {bn ? "পোস্ট দেখুন" : "View post"} <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="text-[11px] text-muted-foreground">{bn ? "ইনবক্স মেসেজ" : "Inbox message"}</p>
                <p className="mt-1 whitespace-pre-line text-slate-100">{viewing.messageText}</p>
              </div>

              {(viewing.resourceUrl || viewing.fileUrl) && (
                <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                  <p className="text-[11px] text-muted-foreground">{bn ? "সংযুক্ত রিসোর্স" : "Attached resource"}</p>
                  {viewing.resourceUrl && (
                    <a
                      href={viewing.resourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1.5 break-all text-xs text-indigo-300 hover:underline"
                    >
                      <Link2 className="h-3.5 w-3.5 shrink-0" />
                      <span>{viewing.resourceUrl}</span>
                    </a>
                  )}
                  {viewing.fileUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewDoc({
                          url: viewing.fileUrl!,
                          name: viewing.fileName || (bn ? "ডকুমেন্ট" : "Document"),
                          type: viewing.fileType || "document",
                        })
                      }
                      className="flex items-center gap-1.5 text-xs text-emerald-300 hover:underline"
                    >
                      {viewing.fileType === "image" ? (
                        <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>
                        {viewing.fileType === "image"
                          ? bn ? "ছবি দেখুন" : "View image"
                          : bn ? "ডকুমেন্ট দেখুন" : "View document"}
                      </span>
                    </button>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-xs">
                <span className="text-muted-foreground">
                  {viewing.triggerMode === "AI_INTENT"
                    ? bn ? "ট্রিগার: AI কমেন্ট পড়ে বুঝে পাঠাবে" : "Trigger: AI Intent"
                    : viewing.triggerMode === "KEYWORDS"
                      ? bn ? `কীওয়ার্ড: ${viewing.keywords || "-"}` : `Keywords: ${viewing.keywords || "-"}`
                      : bn ? "ট্রিগার: সব কমেন্টে" : "Trigger: All comments"}
                </span>
                <span className="font-semibold text-white">
                  {bn ? "পাঠানো হয়েছে:" : "Sent:"} {n(viewing.sentCount)}
                </span>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setViewing(null)}>
              {bn ? "বন্ধ করুন" : "Close"}
            </Button>
            {viewing && !readOnly && (
              <Button
                type="button"
                onClick={() => {
                  const target = viewing;
                  setViewing(null);
                  openEdit(target);
                }}
              >
                <Pencil className="h-4 w-4" />
                {bn ? "এডিট করুন" : "Edit"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Document / Image Preview Modal */}
      <Dialog open={previewDoc !== null} onOpenChange={(o) => !o && setPreviewDoc(null)}>
        <DialogContent className={previewDoc?.type === "image" ? "max-w-2xl" : "max-w-4xl"}>
          <DialogHeader>
            <DialogTitle className="truncate pr-8">{previewDoc?.name || (bn ? "ডকুমেন্ট" : "Document")}</DialogTitle>
          </DialogHeader>
          {previewDoc && (
            <div className="overflow-hidden rounded-xl border border-white/10 bg-black/30">
              {previewDoc.type === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewDoc.url} alt={previewDoc.name} className="max-h-[70vh] w-full object-contain" />
              ) : /\.(pdf|doc|docx|ppt|pptx|xls|xlsx|txt)($|\?)/i.test(previewDoc.url) ? (
                <iframe
                  src={`https://docs.google.com/gview?url=${encodeURIComponent(previewDoc.url)}&embedded=true`}
                  title={previewDoc.name}
                  className="h-[70vh] w-full bg-white"
                />
              ) : (
                <div className="flex flex-col items-center justify-center gap-3 p-8 text-center">
                  <FileText className="h-10 w-10 text-emerald-300" />
                  <p className="text-sm text-slate-200">{previewDoc.name}</p>
                  <Button asChild size="sm">
                    <a href={previewDoc.url} target="_blank" rel="noreferrer" download>
                      {bn ? "ডকুমেন্ট ডাউনলোড করুন" : "Download document"}
                    </a>
                  </Button>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button type="button" onClick={() => setPreviewDoc(null)}>
              {bn ? "বন্ধ করুন" : "Close"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
