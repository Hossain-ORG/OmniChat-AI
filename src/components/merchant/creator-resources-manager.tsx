"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  ExternalLink,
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
import { toast } from "sonner";
import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { EmptyState } from "@/components/shared/empty-state";
import { StatCard } from "@/components/shared/stat-card";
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
}: {
  resources: CreatorPostResource[];
  lang: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const n = (v: number) => localDigits(formatNumber(v), lang);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CreatorPostResource | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<CreatorPostResource | null>(null);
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
    setPublicReplyText(bn ? "{name}, আপনার ইনবক্সে পাঠিয়ে দিয়েছি 📩" : "{name}, sent it to your inbox 📩");
    setAiFollowupEnabled(true);
    setPickerOpen(true);
    setDialogOpen(true);
  }

  function openEdit(r: CreatorPostResource) {
    setEditing(r);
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

  function handleSelectPost(p: MetaChannelPost) {
    setPostId(p.id);
    setChannelType(p.platform === "INSTAGRAM" ? "INSTAGRAM" : "MESSENGER");
    setPostPermalink(p.permalink);
    setPostCaption(p.caption);
    setPostImageUrl(p.imageUrl ?? "");
    if (!title.trim() && p.caption) {
      setTitle(p.caption.slice(0, 60));
    }
    setPickerOpen(false);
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
    if (!postId.trim()) {
      toast.error(bn ? "একটি পোস্ট সিলেক্ট করুন" : "Please select a post");
      return;
    }
    if (title.trim().length < 2) {
      toast.error(bn ? "রিসোর্সের নাম লিখুন" : "Please enter a title");
      return;
    }
    if (!messageText.trim()) {
      toast.error(bn ? "ইনবক্স মেসেজ লিখুন" : "Please enter an inbox message");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...(editing ? { id: editing.id } : {}),
        postId: postId.trim(),
        channelType,
        postPermalink,
        postCaption,
        postImageUrl,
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
        editing ? updateCreatorResourceAction(payload) : createCreatorResourceAction(payload),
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

  const activeCount = resources.filter((r) => r.isActive).length;
  const totalSent = resources.reduce((acc, r) => acc + r.sentCount, 0);

  const filteredPosts = posts.filter((p) => {
    const q = postSearch.trim().toLowerCase();
    if (!q) return true;
    return p.caption.toLowerCase().includes(q) || p.channelName.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid flex-1 gap-3 sm:grid-cols-3">
          <StatCard label={bn ? "মোট পোস্ট রিসোর্স" : "Total Post Resources"} value={n(resources.length)} icon={<Sparkles />} tone="brand" />
          <StatCard label={bn ? "সক্রিয় অটোমেশন" : "Active Automations"} value={n(activeCount)} icon={<Check />} tone="emerald" />
          <StatCard label={bn ? "পাঠানো হয়েছে" : "Resources Sent"} value={n(totalSent)} icon={<Link2 />} tone="amber" />
        </div>
      </div>

      <div className="flex justify-end">
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          {bn ? "নতুন পোস্ট রিসোর্স যোগ করুন" : "Add post resource"}
        </Button>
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
            <Button onClick={openCreate}>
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
                        <span className="inline-flex items-center gap-1 text-emerald-300">
                          {r.fileType === "image" ? <ImageIcon className="h-3 w-3" /> : <FileText className="h-3 w-3" />}
                          {r.fileName || (r.fileType === "image" ? (bn ? "ছবি" : "Image") : "PDF/Doc")}
                        </span>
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
                  <Switch checked={r.isActive} onCheckedChange={(v) => void handleToggle(r, v)} />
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
                  {postId
                    ? postCaption || postId
                    : bn ? "আপনার পেজ থেকে একটি পোস্ট বেছে নিন…" : "Choose a post from your page…"}
                </span>
                <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>

              {pickerOpen && !editing && (
                <div className="rounded-xl border border-white/10 bg-[#0d111d] p-2 shadow-xl">
                  <div className="relative mb-2">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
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
                      filteredPosts.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleSelectPost(p)}
                          className={cn(
                            "flex w-full items-center gap-2.5 rounded-lg p-2 text-left text-xs transition-colors hover:bg-white/[0.06]",
                            postId === p.id && "bg-indigo-500/20",
                          )}
                        >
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
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>{bn ? "রিসোর্সের শিরোনাম" : "Resource title"}</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={bn ? "যেমন: ফ্রি কনটেন্ট প্ল্যানার PDF" : "e.g. Free Content Planner PDF"}
              />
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
                        {bn ? "AI কমেন্ট পড়ে বুঝে পাঠাবে (যে চাইবে শুধু তাকে)" : "AI decides from comment intent"}
                      </SelectItem>
                      <SelectItem value="KEYWORDS">
                        {bn ? "নির্দিষ্ট কীওয়ার্ড মিললে (ক্রেডিট লাগবে না)" : "Specific keywords only (0 credits)"}
                      </SelectItem>
                      <SelectItem value="ALL">
                        {bn ? "সব কমেন্টেই পাঠাবে (ক্রেডিট লাগবে না)" : "Every comment (0 credits)"}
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
                  <div className="space-y-1.5">
                    <Label>{bn ? "রিসোর্স লিংক (ঐচ্ছিক)" : "Resource link (optional)"}</Label>
                    <Input
                      value={resourceUrl}
                      onChange={(e) => setResourceUrl(e.target.value)}
                      placeholder="https://drive.google.com/..."
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label>{bn ? "ছবি বা PDF/ডকুমেন্ট (সর্বোচ্চ ৫ MB)" : "Image or PDF/Doc (max 5 MB)"}</Label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.txt"
                      className="hidden"
                      onChange={handleFileUpload}
                    />
                    {fileUrl ? (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
                        <span className="truncate text-emerald-300">{fileName || (fileType === "image" ? "Image" : "Document")}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setFileUrl("");
                            setFileName("");
                            setFileType("");
                          }}
                          className="text-rose-400 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full justify-start gap-2 text-xs"
                        disabled={uploading}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                        {bn ? "ছবি বা PDF আপলোড করুন" : "Upload image or PDF"}
                      </Button>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      {bn
                        ? "Facebook-এ PDF সরাসরি ফাইল হিসেবে যাবে; Instagram-এ PDF লিংক ও ছবি সরাসরি ইমেজ হিসেবে যাবে।"
                        : "Facebook sends PDF as file; Instagram sends PDF as link and images directly."}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <div>
                    <p className="text-sm font-medium text-white">
                      {bn ? "রিসোর্স পাওয়ার পর ইনবক্সে প্রশ্ন করলে AI উত্তর দেবে" : "Allow AI to reply to inbox follow-up questions"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {bn
                        ? "চালু থাকলে ফলোয়ার রিসোর্স নিয়ে ইনবক্সে প্রশ্ন করলে AI উত্তর দেবে (প্রতি AI রিপ্লাইয়ে ১ ক্রেডিট কাটবে)।"
                        : "When on, AI answers follow-up questions in DM (1 credit per AI reply)."}
                    </p>
                  </div>
                  <Switch checked={aiFollowupEnabled} onCheckedChange={setAiFollowupEnabled} />
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <Label>{bn ? "পোস্টের নিচে পাবলিক রিপ্লাই (ঐচ্ছিক)" : "Public comment reply (optional)"}</Label>
              <Input
                value={publicReplyText}
                onChange={(e) => setPublicReplyText(e.target.value)}
                placeholder={bn ? "যেমন: {name}, ইনবক্সে পাঠিয়ে দিয়েছি 📩" : "e.g. {name}, sent to your inbox 📩"}
              />
              <p className="text-[11px] text-muted-foreground">
                {bn
                  ? "{name} দিলে কমেন্টকারীর নাম বসবে। ফিক্সড লেখা দিলে কোনো ক্রেডিট কাটবে না।"
                  : "{name} inserts commenter's name. Fixed text uses 0 credits."}
              </p>
            </div>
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
    </div>
  );
}
