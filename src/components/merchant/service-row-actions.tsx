"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Link2, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { Service } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { withTopLoader } from "@/components/shared/top-loader";
import { localDigits, type Lang } from "@/lib/i18n";
import { parseProductImages } from "@/lib/product-variants";
import { formatMoney } from "@/lib/utils";
import { deleteServiceAction, setServiceActiveAction, updateServicePostLinksAction } from "@/server/actions/services";

export function ServiceActiveSwitch({
  id,
  isActive,
  title,
  lang = "en",
}: {
  id: string;
  isActive: boolean;
  title?: string;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const [checked, setChecked] = useState(isActive);
  const [confirmNext, setConfirmNext] = useState<boolean | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function confirmToggle() {
    if (confirmNext === null) return;
    const next = confirmNext;
    setChecked(next);
    startTransition(async () => {
      const result = await withTopLoader(() => setServiceActiveAction({ id, isActive: next }));
      if (result.ok) toast.success(result.message);
      else {
        setChecked(!next);
        toast.error(result.message);
      }
      setConfirmNext(null);
      router.refresh();
    });
  }

  return (
    <>
      <Switch
        checked={checked}
        disabled={pending}
        aria-label={bn ? "AI-তে দৃশ্যমান" : "Visible to AI"}
        onCheckedChange={(next) => setConfirmNext(next)}
      />

      <Dialog open={confirmNext !== null} onOpenChange={(o) => !o && !pending && setConfirmNext(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {confirmNext
                ? bn
                  ? "সার্ভিসটি AI-তে চালু করবেন?"
                  : "Enable service for AI?"
                : bn
                  ? "সার্ভিসটি AI থেকে লুকাবেন?"
                  : "Hide service from AI?"}
            </DialogTitle>
            <DialogDescription>
              {confirmNext
                ? bn
                  ? `“${title ?? "এই সার্ভিস"}” এখন থেকে AI কাস্টমারদের দেখাবে ও বুকিং নিতে পারবে।`
                  : `“${title ?? "This service"}” will be offered by the AI to customers.`
                : bn
                  ? `“${title ?? "এই সার্ভিস"}” বন্ধ থাকলে AI কাস্টমারদের এটি দেখাবে না।`
                  : `“${title ?? "This service"}” will be hidden from the AI until enabled again.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmNext(null)} disabled={pending}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button type="button" variant={confirmNext ? "default" : "destructive"} disabled={pending} onClick={confirmToggle}>
              {pending && <Loader2 className="animate-spin" />}
              {confirmNext ? (bn ? "হ্যাঁ, চালু করুন" : "Yes, enable") : bn ? "হ্যাঁ, লুকান" : "Yes, hide"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ServiceRowActions({
  service,
  currency = "BDT",
  bookingCount = 0,
  lang = "en",
}: {
  service: Service;
  currency?: string;
  bookingCount?: number;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const [viewOpen, setViewOpen] = useState(false);
  const [previewImg, setPreviewImg] = useState<{ url: string } | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [postLinks, setPostLinks] = useState<string[]>(service.linkedPostUrls ?? []);
  const [newPostLink, setNewPostLink] = useState("");
  const [savingLinks, setSavingLinks] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function openConnectModal() {
    setPostLinks(service.linkedPostUrls ?? []);
    setNewPostLink("");
    setConnectOpen(true);
  }

  function addLink() {
    const trimmed = newPostLink.trim();
    if (!trimmed) return;
    if (!/^https?:\/\/\S+\.\S+$/i.test(trimmed)) {
      toast.error(bn ? "সঠিক Facebook বা Instagram পোস্টের লিংক দিন" : "Enter a valid Facebook or Instagram post URL");
      return;
    }
    if (!postLinks.includes(trimmed)) {
      setPostLinks((prev) => [...prev, trimmed]);
    }
    setNewPostLink("");
  }

  async function saveLinks() {
    const pendingTrimmed = newPostLink.trim();
    if (pendingTrimmed && !/^https?:\/\/\S+\.\S+$/i.test(pendingTrimmed)) {
      toast.error(bn ? "সঠিক Facebook বা Instagram পোস্টের লিংক দিন" : "Enter a valid Facebook or Instagram post URL");
      return;
    }
    const finalLinks =
      pendingTrimmed && !postLinks.includes(pendingTrimmed) ? [...postLinks, pendingTrimmed] : postLinks;
    setSavingLinks(true);
    try {
      const res = await withTopLoader(() =>
        updateServicePostLinksAction({ id: service.id, linkedPostUrls: finalLinks }),
      );
      if (res.ok) {
        toast.success(res.message);
        setConnectOpen(false);
        setNewPostLink("");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    } finally {
      setSavingLinks(false);
    }
  }

  return (
    <>
      <div className="flex items-center justify-end gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={
            (service.linkedPostUrls?.length ?? 0) > 0
              ? "h-8 gap-1 px-2 text-xs text-emerald-300 hover:bg-emerald-500/15 hover:text-emerald-200"
              : "h-8 gap-1 px-2 text-xs text-slate-300 hover:bg-white/[0.08] hover:text-white"
          }
          onClick={openConnectModal}
          title={bn ? "পোস্ট লিংক যুক্ত করুন (ঐচ্ছিক)" : "Connect Facebook/Instagram post (optional)"}
        >
          <Link2 className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">{bn ? "পোস্ট" : "Post"}</span>
          {(service.linkedPostUrls?.length ?? 0) > 0 && (
            <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-emerald-200">
              {localDigits(service.linkedPostUrls.length, lang)}
            </span>
          )}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-sky-300 hover:bg-sky-500/15 hover:text-sky-200"
          onClick={() => setViewOpen(true)}
          title={bn ? "বিস্তারিত দেখুন" : "View details"}
        >
          <Eye className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-slate-300 hover:bg-white/[0.08] hover:text-white"
          asChild
          title={bn ? "এডিট" : "Edit service"}
        >
          <Link href={`/dashboard/services/${service.id}/edit`}>
            <Pencil className="h-4 w-4" />
          </Link>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-rose-400 hover:bg-rose-500/15 hover:text-rose-300"
          onClick={() => setDeleteOpen(true)}
          title={bn ? "ডিলিট" : "Delete service"}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="flex max-h-[90vh] max-w-xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
            <DialogTitle>{service.title}</DialogTitle>
            <div className="flex flex-wrap items-center gap-2 pt-1.5">
              {service.category && <Badge variant="outline">{service.category}</Badge>}
              <Badge variant={service.isActive ? "success" : "secondary"}>
                {service.isActive ? (bn ? "AI-তে দৃশ্যমান" : "Visible to AI") : bn ? "AI থেকে লুকানো" : "Hidden from AI"}
              </Badge>
            </div>
          </DialogHeader>
          <div className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {(() => {
              const allImgs = parseProductImages(service);
              return (
                allImgs.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">
                      {bn ? `সার্ভিসের ছবি (${localDigits(allImgs.length, lang)})` : `Photos (${allImgs.length})`}
                    </p>
                    <div className="grid grid-cols-4 gap-2">
                      {allImgs.map((img, i) => (
                        <button
                          key={`${img.url}-${i}`}
                          type="button"
                          onClick={() => setPreviewImg({ url: img.url })}
                          className="group cursor-zoom-in overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] transition hover:border-white/25"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={img.url} alt={service.title} className="h-20 w-full object-cover transition-transform duration-200 group-hover:scale-105" />
                        </button>
                      ))}
                    </div>
                  </div>
                )
              );
            })()}

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="text-[11px] text-muted-foreground">{bn ? "ফি / দাম" : "Fee / Price"}</p>
                <p className="mt-1 text-base font-semibold tabular-nums text-white">
                  {localDigits(formatMoney(service.price, currency), lang)}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="text-[11px] text-muted-foreground">{bn ? "সময়কাল" : "Duration"}</p>
                <p className="mt-1 text-sm font-semibold text-white">{service.duration || "—"}</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="text-[11px] text-muted-foreground">{bn ? "মোট বুকিং" : "Bookings"}</p>
                <p className="mt-1 text-base font-semibold tabular-nums text-white">{localDigits(bookingCount, lang)}</p>
              </div>
            </div>

            {service.packages && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">{bn ? "প্যাকেজ / টায়ার" : "Packages"}</p>
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-sm text-slate-200">
                  {service.packages}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">{bn ? "বিবরণ" : "Description"}</p>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-sm leading-relaxed text-slate-200 whitespace-pre-line">
                {service.description?.trim() ? service.description : bn ? "কোনো বিবরণ দেওয়া হয়নি।" : "No description provided."}
              </div>
            </div>
          </div>
          <DialogFooter className="shrink-0 border-t border-white/[0.08] bg-background/95 px-6 py-4">
            <Button type="button" variant="outline" onClick={() => setViewOpen(false)}>
              {bn ? "বন্ধ করুন" : "Close"}
            </Button>
            <Button asChild>
              <Link href={`/dashboard/services/${service.id}/edit`}>
                <Pencil className="h-4 w-4" /> {bn ? "এডিট করুন" : "Edit service"}
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={connectOpen} onOpenChange={setConnectOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{bn ? "পোস্ট লিংক যুক্ত করুন (ঐচ্ছিক)" : "Connect Facebook / Instagram post"}</DialogTitle>
            <DialogDescription>
              {bn
                ? "এই সার্ভিসের সাথে সম্পর্কিত পোস্টের লিংক যোগ করে দিলে কেউ ওই পোস্টে কমেন্ট করলে AI সাথে সাথে সার্ভিসটি চিনে সঠিক উত্তর দেবে।"
                : "Paste Facebook or Instagram post links for this service so the AI instantly knows which service a commenter is asking about."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="flex gap-2">
              <Input
                value={newPostLink}
                onChange={(e) => setNewPostLink(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addLink();
                  }
                }}
                placeholder="https://www.facebook.com/... or https://www.instagram.com/p/..."
              />
              <Button type="button" variant="outline" onClick={addLink}>
                <Plus className="h-4 w-4" />
                {bn ? "যোগ" : "Add"}
              </Button>
            </div>
            {postLinks.length > 0 && (
              <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                {postLinks.map((url) => (
                  <div
                    key={url}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-slate-200"
                  >
                    <span className="truncate">{url}</span>
                    <button
                      type="button"
                      onClick={() => setPostLinks((prev) => prev.filter((u) => u !== url))}
                      className="shrink-0 text-rose-400 hover:text-rose-300"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConnectOpen(false)} disabled={savingLinks}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button type="button" onClick={saveLinks} disabled={savingLinks}>
              {savingLinks && <Loader2 className="animate-spin" />}
              {bn ? "সংরক্ষণ করুন" : "Save links"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{bn ? `“${service.title}” ডিলিট করবেন?` : `Delete “${service.title}”?`}</DialogTitle>
            <DialogDescription>
              {bn
                ? "AI সাথে সাথে এটি অফার করা বন্ধ করবে। পুরোনো বুকিংয়ের তথ্য ঠিক থাকবে। এটি আর ফিরিয়ে আনা যাবে না।"
                : "The AI stops offering it immediately. Past bookings keep their snapshot. This cannot be undone."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)} disabled={pending}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await withTopLoader(() => deleteServiceAction({ id: service.id }));
                  if (result.ok) toast.success(result.message);
                  else toast.error(result.message);
                  setDeleteOpen(false);
                  router.refresh();
                })
              }
            >
              {pending && <Loader2 className="animate-spin" />} {bn ? "ডিলিট করুন" : "Delete service"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(previewImg)} onOpenChange={(open) => !open && setPreviewImg(null)}>
        <DialogContent className="max-w-2xl overflow-hidden p-4">
          <DialogHeader className="pr-10">
            <DialogTitle className="truncate text-sm">{service.title}</DialogTitle>
          </DialogHeader>
          {previewImg && (
            <div className="flex items-center justify-center rounded-xl border border-white/10 bg-black/40 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previewImg.url} alt={service.title} className="max-h-[75vh] w-auto rounded-lg object-contain" />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
