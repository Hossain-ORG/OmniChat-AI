"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, Loader2, Package, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Product } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ProductDialog } from "@/components/merchant/product-dialog";
import { withTopLoader } from "@/components/shared/top-loader";
import { localDigits, type Lang } from "@/lib/i18n";
import { formatMoney } from "@/lib/utils";
import { deleteProductAction, setProductActiveAction } from "@/server/actions/products";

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
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <>
      <div className="flex items-center justify-end gap-1">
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
          onClick={() => setEditOpen(true)}
          title={bn ? "এডিট" : "Edit product"}
          aria-label={bn ? `${product.title} এডিট করুন` : `Edit ${product.title}`}
        >
          <Pencil className="h-4 w-4" />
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
            <DialogTitle>{bn ? "পণ্যের বিস্তারিত" : "Product details"}</DialogTitle>
            <DialogDescription>
              {bn ? "কাস্টমারদের সাথে চ্যাটে AI এই তথ্য ব্যবহার করে।" : "Information the AI uses when chatting with customers."}
            </DialogDescription>
          </DialogHeader>
          <div className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              {product.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={product.imageUrl}
                  alt={product.title}
                  className="h-28 w-28 shrink-0 rounded-xl border border-white/10 object-cover"
                />
              ) : (
                <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-muted-foreground">
                  <Package className="h-8 w-8" />
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-2">
                <h3 className="text-base font-semibold leading-snug text-white">{product.title}</h3>
                <div className="flex flex-wrap gap-2">
                  {product.category && <Badge variant="outline">{product.category}</Badge>}
                  <Badge variant={product.isActive ? "success" : "secondary"}>
                    {product.isActive ? (bn ? "AI-তে দৃশ্যমান" : "Visible to AI") : bn ? "AI থেকে লুকানো" : "Hidden from AI"}
                  </Badge>
                  {product.stock === 0 && <Badge variant="destructive">{bn ? "স্টক শেষ" : "Out of stock"}</Badge>}
                </div>
              </div>
            </div>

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
            <Button
              type="button"
              onClick={() => {
                setViewOpen(false);
                setEditOpen(true);
              }}
            >
              <Pencil className="h-4 w-4" /> {bn ? "এডিট করুন" : "Edit product"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ProductDialog
        product={product}
        existingCategories={existingCategories}
        open={editOpen}
        onOpenChange={setEditOpen}
        lang={lang}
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
    </>
  );
}
