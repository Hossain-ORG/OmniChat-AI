"use client";

import { useEffect, useState } from "react";
import { Check, ChevronDown, Link2, Loader2, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { localDigits, type Lang } from "@/lib/i18n";
import type { MetaChannelPost } from "@/lib/meta";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export function PostPickerModal({
  open,
  onOpenChange,
  itemTitle,
  postLinks,
  onChangePostLinks,
  onSave,
  saving,
  lang = "en",
  description,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemTitle: string;
  postLinks: string[];
  onChangePostLinks: (next: string[]) => void;
  onSave: (pendingInputUrl: string) => void;
  saving: boolean;
  lang?: Lang;
  description: string;
}) {
  const bn = lang === "bn";
  const [pickerOpen, setPickerOpen] = useState(true);
  const [search, setSearch] = useState("");
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [posts, setPosts] = useState<MetaChannelPost[]>([]);
  const [hasConnectedMeta, setHasConnectedMeta] = useState(true);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  async function loadPosts(force = false) {
    if (loadingPosts || (loadedOnce && !force)) return;
    setLoadingPosts(true);
    try {
      const res = await fetch("/api/meta/posts", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { posts: MetaChannelPost[]; hasConnectedMeta: boolean };
      setPosts(data.posts ?? []);
      setHasConnectedMeta(Boolean(data.hasConnectedMeta));
      setLoadedOnce(true);
    } finally {
      setLoadingPosts(false);
    }
  }

  useEffect(() => {
    if (open) {
      setSearch("");
      setPickerOpen(true);
      void loadPosts(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function togglePostUrl(url: string) {
    if (postLinks.includes(url)) {
      onChangePostLinks(postLinks.filter((u) => u !== url));
    } else {
      onChangePostLinks([...postLinks, url]);
    }
  }

  const filteredPosts = search.trim()
    ? posts.filter((p) => {
        const q = search.trim().toLowerCase();
        return p.caption.toLowerCase().includes(q) || p.channelName.toLowerCase().includes(q);
      })
    : posts;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] max-w-lg flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
          <DialogTitle className="leading-snug">{itemTitle}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="scrollbar-thin flex-1 space-y-3 overflow-y-auto px-6 py-4">
          {/* Facebook / Instagram Post Dropdown Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = !pickerOpen;
                  setPickerOpen(next);
                  if (next && !loadedOnce) void loadPosts(true);
                }}
                className="flex flex-1 items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-left text-xs font-medium text-slate-200 transition hover:bg-white/[0.08]"
              >
                <span className="flex items-center gap-2">
                  <FacebookIcon className="h-3.5 w-3.5 text-sky-400" />
                  <InstagramIcon className="h-3.5 w-3.5 text-pink-400" />
                  <span>
                    {bn
                      ? "Facebook / Instagram পোস্ট থেকে বেছে নিন"
                      : "Select from Facebook / Instagram posts"}
                  </span>
                </span>
                {loadingPosts ? (
                  <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                ) : (
                  <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${pickerOpen ? "rotate-180" : ""}`} />
                )}
              </button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0"
                disabled={loadingPosts}
                onClick={() => void loadPosts(true)}
                title={bn ? "পোস্ট রিফ্রেশ করুন" : "Refresh posts"}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingPosts ? "animate-spin" : ""}`} />
              </Button>
            </div>

            {pickerOpen && (
              <div className="space-y-2 rounded-xl border border-white/10 bg-[#0b0e18] p-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={bn ? "পোস্টের লেখা লিখে খুঁজুন..." : "Search post caption..."}
                    className="h-8 pl-8 text-xs"
                  />
                </div>

                {loadingPosts ? (
                  <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {bn ? "পোস্ট লোড হচ্ছে..." : "Loading posts..."}
                  </div>
                ) : !hasConnectedMeta ? (
                  <p className="py-4 text-center text-xs text-slate-400">
                    {bn
                      ? "কোনো Facebook বা Instagram চ্যানেল কানেক্ট করা নেই। চ্যানেল পেজ থেকে কানেক্ট করুন।"
                      : "No Facebook or Instagram channel connected yet. Connect in Channels first."}
                  </p>
                ) : filteredPosts.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">
                    {bn ? "কোনো পোস্ট পাওয়া যায়নি।" : "No posts found."}
                  </p>
                ) : (
                  <div className="scrollbar-thin max-h-56 space-y-1.5 overflow-y-auto pr-1">
                    {filteredPosts.map((post) => {
                      const selected = postLinks.includes(post.permalink);
                      return (
                        <button
                          key={`${post.platform}-${post.id}`}
                          type="button"
                          onClick={() => togglePostUrl(post.permalink)}
                          className={`flex w-full items-center gap-2.5 rounded-lg border p-2 text-left transition ${
                            selected
                              ? "border-emerald-500/40 bg-emerald-500/10"
                              : "border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.06]"
                          }`}
                        >
                          {post.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={post.imageUrl} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-white/[0.05] text-slate-400">
                              {post.platform === "INSTAGRAM" ? (
                                <InstagramIcon className="h-4 w-4 text-pink-400" />
                              ) : (
                                <FacebookIcon className="h-4 w-4 text-sky-400" />
                              )}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                              <span className={post.platform === "INSTAGRAM" ? "text-pink-300" : "text-sky-300"}>
                                {post.platform === "INSTAGRAM" ? "Instagram" : "Facebook"}
                              </span>
                              <span>·</span>
                              <span className="truncate">{post.channelName}</span>
                            </div>
                            <p className="line-clamp-2 text-xs text-slate-200">{post.caption}</p>
                          </div>
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                              selected
                                ? "border-emerald-400 bg-emerald-500 text-white"
                                : "border-white/15 text-slate-400"
                            }`}
                          >
                            {selected ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Connected summary */}
          {postLinks.length > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-2 font-medium text-emerald-200">
                <Link2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                {bn
                  ? `${localDigits(postLinks.length, lang)}টি পোস্ট কানেক্টেড`
                  : `${postLinks.length} ${postLinks.length === 1 ? "post" : "posts"} connected`}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setConfirmClearOpen(true)}
                aria-label={bn ? "সব পোস্ট সরান" : "Remove all posts"}
                title={bn ? "সব পোস্ট সরান" : "Remove all posts"}
                className="h-7 w-7 shrink-0 text-rose-400 hover:bg-rose-500/15 hover:text-rose-300"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 border-t border-white/[0.08] bg-background/95 px-6 py-4">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            {bn ? "বাতিল" : "Cancel"}
          </Button>
          <Button type="button" onClick={() => onSave("")} disabled={saving}>
            {saving && <Loader2 className="animate-spin" />}
            {bn ? "লিংক সেভ করুন" : "Save links"}
          </Button>
        </DialogFooter>
      </DialogContent>

      <Dialog open={confirmClearOpen} onOpenChange={setConfirmClearOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{bn ? "সব কানেক্টেড পোস্ট সরিয়ে ফেলবেন?" : "Remove all connected posts?"}</DialogTitle>
            <DialogDescription>
              {bn
                ? `এই পণ্য/সার্ভিসের সাথে যুক্ত ${localDigits(postLinks.length, lang)}টি পোস্টের সবগুলো সরিয়ে ফেলা হবে।`
                : `All ${postLinks.length} connected posts will be unlinked from this item.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmClearOpen(false)}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                onChangePostLinks([]);
                setConfirmClearOpen(false);
              }}
            >
              {bn ? "হ্যাঁ, সব সরান" : "Yes, remove all"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}
