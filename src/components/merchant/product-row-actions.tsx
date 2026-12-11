"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Link2, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { Product } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { withTopLoader } from "@/components/shared/top-loader";
import { localDigits, type Lang } from "@/lib/i18n";
import { parseProductImages, parseVariantStocks } from "@/lib/product-variants";
import { formatMoney } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { deleteProductAction, setProductActiveAction, updateProductPostLinksAction } from "@/server/actions/products";

export function ProductActiveSwitch({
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
      const result = await withTopLoader(() => setProductActiveAction({ id, isActive: next }));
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

      <Dialog open={confirmNext !== null} onOpenChange={(open) => !open && !pending && setConfirmNext(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {confirmNext
                ? bn
                  ? `“${title ?? "পণ্য"}” AI-তে চালু করবেন?`
                  : `Show “${title ?? "product"}” to the AI?`
                : bn
                  ? `“${title ?? "পণ্য"}” AI থেকে লুকাবেন?`
                  : `Hide “${title ?? "product"}” from the AI?`}
            </DialogTitle>
            <DialogDescription>
              {confirmNext
                ? bn
                  ? "চালু করলে AI কাস্টমারদের এই পণ্যের দাম, স্টক ও তথ্য দেখাবে এবং অর্ডার নিতে পারবে।"
                  : "When enabled, the AI will quote this product's price, check stock, and accept orders."
                : bn
                  ? "বন্ধ করলে AI কাস্টমারদের আর এই পণ্য দেখাবে না বা অর্ডার নেবে না।"
                  : "When hidden, the AI will stop offering this product to customers."}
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

export function ProductRowActions({
  product,
  existingCategories = [],
  currency = "BDT",
  orderCount = 0,
  lang = "en",
}: {
  product: Product;
  existingCategories?: string[];
  currency?: string;
  orderCount?: number;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const [viewOpen, setViewOpen] = useState(false);
  const [previewImg, setPreviewImg] = useState<{ url: string; variant?: string } | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [postLinks, setPostLinks] = useState<string[]>(product.linkedPostUrls ?? []);
  const [newPostLink, setNewPostLink] = useState("");
  const [savingLinks, setSavingLinks] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function openConnectModal() {
    setPostLinks(product.linkedPostUrls ?? []);
    setNewPostLink("");
    setConnectOpen(true);
  }

  function addLink() {
    const trimmed = newPostLink.trim();
    if (!trimmed) return;
    if (!postLinks.includes(trimmed)) {
      setPostLinks((prev) => [...prev, trimmed]);
    }
    setNewPostLink("");
  }

  async function saveLinks() {
    const pendingTrimmed = newPostLink.trim();
    const finalLinks =
      pendingTrimmed && !postLinks.includes(pendingTrimmed)
        ? [...postLinks, pendingTrimmed]
        : postLinks;
    setSavingLinks(true);
    try {
      const res = await withTopLoader(() =>
        updateProductPostLinksAction({ id: product.id, linkedPostUrls: finalLinks }),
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
            (product.linkedPostUrls?.length ?? 0) > 0
              ? "h-8 gap-1 px-2 text-xs text-emerald-300 hover:bg-emerald-500/15 hover:text-emerald-200"
              : "h-8 gap-1 px-2 text-xs text-slate-300 hover:bg-white/[0.08] hover:text-white"
          }
          onClick={openConnectModal}
          title={bn ? "পোস্ট লিংক যুক্ত করুন (ঐচ্ছিক)" : "Connect Facebook/Instagram post (optional)"}
        >
          <Link2 className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">{bn ? "পোস্ট" : "Post"}</span>
          {(product.linkedPostUrls?.length ?? 0) > 0 && (
            <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-emerald-200">
              {localDigits(product.linkedPostUrls.length, lang)}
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
          aria-label={bn ? `${product.title}-এর বিস্তারিত দেখুন` : `View ${product.title}`}
        >
          <Eye className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-slate-300 hover:bg-white/[0.08] hover:text-white"
          asChild
          title={bn ? "এডিট" : "Edit product"}
          aria-label={bn ? `${product.title} এডিট করুন` : `Edit ${product.title}`}
        >
          <Link href={`/dashboard/products/${product.id}/edit`}>
            <Pencil className="h-4 w-4" />
          </Link>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-rose-400 hover:bg-rose-500/15 hover:text-rose-300"
          onClick={() => setDeleteOpen(true)}
          title={bn ? "ডিলিট" : "Delete product"}
          aria-label={bn ? `${product.title} ডিলিট করুন` : `Delete ${product.title}`}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="flex max-h-[90vh] max-w-xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
            <DialogTitle>{product.title}</DialogTitle>
            <div className="flex flex-wrap items-center gap-2 pt-1.5">
              {product.category && <Badge variant="outline">{product.category}</Badge>}
              <Badge variant={product.isActive ? "success" : "secondary"}>
                {product.isActive ? (bn ? "AI-তে দৃশ্যমান" : "Visible to AI") : bn ? "AI থেকে লুকানো" : "Hidden from AI"}
              </Badge>
              {product.stock === 0 && <Badge variant="destructive">{bn ? "স্টক শেষ" : "Out of stock"}</Badge>}
            </div>
          </DialogHeader>
          <div className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {(() => {
              const allImgs = parseProductImages(product);
              const vStocks = parseVariantStocks(product.variantStocks);
              return (
                <>
                  {allImgs.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-muted-foreground">
                        {bn ? `সব ছবি (${localDigits(allImgs.length, lang)})` : `All photos (${allImgs.length})`}
                      </p>
                      <div className="grid grid-cols-4 gap-2">
                        {allImgs.map((img, i) => (
                          <button
                            key={`${img.url}-${i}`}
                            type="button"
                            onClick={() => setPreviewImg(img)}
                            className="group cursor-zoom-in overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] text-left transition hover:border-white/25"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={img.url} alt={img.variant ?? product.title} className="h-20 w-full object-cover transition-transform duration-200 group-hover:scale-105" />
                            {img.variant && (
                              <p className="truncate border-t border-white/10 px-1.5 py-1 text-center text-[10px] text-slate-300">
                                {img.variant}
                              </p>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {vStocks.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-muted-foreground">
                        {bn ? "ভ্যারিয়েন্ট অনুযায়ী স্টক" : "Variant-wise stock"}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {vStocks.map((vs, idx) => (
                          <Badge key={`${vs.variant}-${idx}`} variant={vs.stock > 0 ? "outline" : "destructive"}>
                            {vs.variant}: {localDigits(vs.stock, lang)}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              );
            })()}

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="text-[11px] text-muted-foreground">{bn ? "দাম" : "Price"}</p>
                <p className="mt-1 text-base font-semibold tabular-nums text-white">
                  {localDigits(formatMoney(product.price, currency), lang)}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="text-[11px] text-muted-foreground">{bn ? "স্টক" : "Stock"}</p>
                <p className="mt-1 text-base font-semibold tabular-nums text-white">{localDigits(product.stock, lang)}</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="text-[11px] text-muted-foreground">{bn ? "অর্ডার" : "Orders"}</p>
                <p className="mt-1 text-base font-semibold tabular-nums text-white">{localDigits(orderCount, lang)}</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">{bn ? "ভ্যারিয়েন্ট" : "Variants"}</p>
              <p className="rounded-xl border border-white/[0.08] bg-white/[0.02] px-3.5 py-2.5 text-sm text-slate-200">
                {product.variants || (bn ? "কোনো ভ্যারিয়েন্ট দেওয়া হয়নি" : "No variants specified")}
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">{bn ? "বিবরণ" : "Description"}</p>
              <p className="whitespace-pre-wrap rounded-xl border border-white/[0.08] bg-white/[0.02] px-3.5 py-3 text-sm leading-relaxed text-slate-200">
                {product.description || (bn ? "কোনো বিবরণ দেওয়া হয়নি" : "No description provided")}
              </p>
            </div>
          </div>
          <DialogFooter className="shrink-0 border-t border-white/[0.08] bg-background/95 px-6 py-4">
            <Button type="button" variant="outline" onClick={() => setViewOpen(false)}>
              {bn ? "বন্ধ করুন" : "Close"}
            </Button>
            <Button type="button" asChild>
              <Link href={`/dashboard/products/${product.id}/edit`}>
                <Pencil className="h-4 w-4" /> {bn ? "এডিট করুন" : "Edit product"}
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={connectOpen} onOpenChange={(next) => !savingLinks && setConnectOpen(next)}>
        <DialogContent className="flex max-h-[90vh] max-w-lg flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
            <DialogTitle className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-[#7db4ff]" />
              {bn ? `পোস্ট কানেক্ট করুন — ${product.title}` : `Connect posts — ${product.title}`}
            </DialogTitle>
            <DialogDescription>
              {bn
                ? "এই পণ্য সম্পর্কিত Facebook বা Instagram পোস্টের লিংক পেস্ট করুন। ওই পোস্টে কেউ কমেন্ট করলে AI সরাসরি এই পণ্যের তথ্য দিয়ে উত্তর দেবে।"
                : "Paste Facebook or Instagram post links for this product. When someone comments on those posts, the AI will identify this exact product."}
            </DialogDescription>
          </DialogHeader>
          <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-4">
            <div className="flex gap-2">
              <Input
                value={newPostLink}
                onChange={(e) => setNewPostLink(e.target.value)}
                placeholder="https://www.facebook.com/... বা https://www.instagram.com/p/..."
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addLink();
                  }
                }}
              />
              <Button type="button" variant="outline" onClick={addLink} disabled={!newPostLink.trim()}>
                <Plus className="h-4 w-4" /> {bn ? "যোগ" : "Add"}
              </Button>
            </div>

            {postLinks.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-muted-foreground">
                {bn ? "এখনো কোনো পোস্ট লিংক যোগ করা হয়নি (ঐচ্ছিক)।" : "No post links connected yet (optional)."}
              </p>
            ) : (
              <ul className="space-y-2">
                {postLinks.map((url, idx) => (
                  <li
                    key={`${url}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs"
                  >
                    <span className="min-w-0 flex-1 truncate font-mono text-slate-200" title={url}>
                      {url}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPostLinks((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-md p-1 text-rose-400 hover:bg-rose-500/15 hover:text-rose-300"
                      aria-label={bn ? "লিংক সরান" : "Remove link"}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <DialogFooter className="shrink-0 border-t border-white/[0.08] bg-background/95 px-6 py-4">
            <Button type="button" variant="outline" onClick={() => setConnectOpen(false)} disabled={savingLinks}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button type="button" onClick={saveLinks} disabled={savingLinks}>
              {savingLinks && <Loader2 className="animate-spin" />}
              {bn ? "সেভ করুন" : "Save links"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{bn ? `“${product.title}” ডিলিট করবেন?` : `Delete “${product.title}”?`}</DialogTitle>
            <DialogDescription>
              {bn
                ? "AI সাথে সাথে এটি দেখানো বন্ধ করবে। পুরোনো অর্ডারে তথ্য থেকে যাবে। এটি আর ফিরিয়ে আনা যাবে না।"
                : "The AI stops offering it immediately. Past orders keep their item snapshot. This cannot be undone."}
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
                  const result = await withTopLoader(() => deleteProductAction({ id: product.id }));
                  if (result.ok) toast.success(result.message);
                  else toast.error(result.message);
                  setDeleteOpen(false);
                  router.refresh();
                })
              }
            >
              {pending && <Loader2 className="animate-spin" />} {bn ? "ডিলিট করুন" : "Delete product"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(previewImg)} onOpenChange={(open) => !open && setPreviewImg(null)}>
        <DialogContent className="max-w-2xl overflow-hidden p-4">
          <DialogHeader className="pr-10">
            <DialogTitle className="truncate text-sm">
              {previewImg?.variant ? `${product.title} — ${previewImg.variant}` : product.title}
            </DialogTitle>
          </DialogHeader>
          {previewImg && (
            <div className="flex items-center justify-center rounded-xl border border-white/10 bg-black/40 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewImg.url}
                alt={previewImg.variant ?? product.title}
                className="max-h-[75vh] w-auto rounded-lg object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
