"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Link2, Loader2, Pencil, Trash2 } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Product } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { withTopLoader } from "@/components/shared/top-loader";
import { localDigits, type Lang } from "@/lib/i18n";
import { parseProductImages, parseVariantStocks } from "@/lib/product-variants";
import { formatMoney } from "@/lib/utils";
import { PostPickerModal } from "@/components/merchant/post-picker-modal";
import { deleteProductAction, setProductActiveAction, updateProductPostLinksAction } from "@/server/actions/products";

export function ProductActiveSwitch({
  id,
  isActive,
  title,
  lang = "en",
  readOnly = false,
}: {
  id: string;
  isActive: boolean;
  title?: string;
  lang?: Lang;
  readOnly?: boolean;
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
        disabled={pending || readOnly}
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
  readOnly = false,
}: {
  product: Product;
  existingCategories?: string[];
  currency?: string;
  orderCount?: number;
  lang?: Lang;
  /** View-only products access: only the details view. */
  readOnly?: boolean;
}) {
  const bn = lang === "bn";
  const [viewOpen, setViewOpen] = useState(false);
  const [previewImg, setPreviewImg] = useState<{ url: string; variant?: string } | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [postLinks, setPostLinks] = useState<string[]>(product.linkedPostUrls ?? []);
  const [savingLinks, setSavingLinks] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function openConnectModal() {
    setPostLinks(product.linkedPostUrls ?? []);
    setConnectOpen(true);
  }

  async function saveLinks(pendingInputUrl: string) {
    const pendingTrimmed = pendingInputUrl.trim();
    if (pendingTrimmed && !/^https?:\/\/\S+\.\S+$/i.test(pendingTrimmed)) {
      toast.error(bn ? "সঠিক Facebook বা Instagram পোস্টের লিংক দিন" : "Enter a valid Facebook or Instagram post URL");
      return;
    }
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
        {!readOnly && (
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
        )}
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
        {!readOnly && (
          <>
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
          </>
        )}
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
            {!readOnly && (
            <Button type="button" asChild>
              <Link href={`/dashboard/products/${product.id}/edit`}>
                <Pencil className="h-4 w-4" /> {bn ? "এডিট করুন" : "Edit product"}
              </Link>
            </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PostPickerModal
        open={connectOpen}
        onOpenChange={(next) => !savingLinks && setConnectOpen(next)}
        itemTitle={product.title}
        postLinks={postLinks}
        onChangePostLinks={setPostLinks}
        onSave={saveLinks}
        saving={savingLinks}
        lang={lang}
        description={
          bn
            ? "ড্রপডাউন থেকে Facebook বা Instagram পোস্ট সিলেক্ট করুন। ওই পোস্টে কেউ কমেন্ট করলে AI সরাসরি এই পণ্যের তথ্য দিয়ে উত্তর দেবে।"
            : "Select a Facebook or Instagram post from the dropdown. When someone comments on those posts, the AI will identify this exact product."
        }
      />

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
