"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import type { Product } from "@prisma/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { NumberInput } from "@/components/shared/number-input";
import { ImageUploader } from "@/components/shared/image-uploader";
import { handleActionResult } from "@/lib/form-feedback";
import { withTopLoader } from "@/components/shared/top-loader";
import type { Lang } from "@/lib/i18n";
import { productSchema, type ProductInput } from "@/lib/validations/product";
import { createProductAction, updateProductAction } from "@/server/actions/products";

function toFormValues(product?: Product): ProductInput {
  return {
    title: product?.title ?? "",
    price: product?.price ?? Number.NaN,
    stock: product?.stock ?? 0,
    description: product?.description ?? "",
    imageUrl: product?.imageUrl ?? "",
    variants: product?.variants ?? "",
    isActive: product?.isActive ?? true,
  };
}

/** Create / edit a product in a dialog. Pass `product` to edit. */
export function ProductDialog({
  product,
  trigger,
  open: controlledOpen,
  onOpenChange,
  lang = "en",
}: {
  product?: Product;
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const router = useRouter();
  const form = useForm<ProductInput>({ resolver: zodResolver(productSchema), mode: "onChange", defaultValues: toFormValues(product) });

  const onSubmit = form.handleSubmit(async (values) => {
    const result = await withTopLoader(() => (product ? updateProductAction({ ...values, id: product.id }) : createProductAction(values)));
    if (handleActionResult(result, form)) {
      setOpen(false);
      if (!product) form.reset(toFormValues());
      router.refresh();
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) form.reset(toFormValues(product));
      }}
    >
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
          <DialogTitle>{product ? (bn ? "পণ্য এডিট করুন" : "Edit product") : bn ? "নতুন পণ্য যোগ করুন" : "Add a product"}</DialogTitle>
          <DialogDescription>
            {bn
              ? "চালু থাকা পণ্যগুলো দেখে AI কাস্টমারদের দাম ও স্টক জানায়।"
              : "Active products are the AI's knowledge base — it quotes these prices and checks this stock."}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
            <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-4">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{bn ? "পণ্যের নাম" : "Product title"}</FormLabel>
                  <FormControl>
                    <Input placeholder={bn ? "যেমন: ওয়্যারলেস নেকব্যান্ড প্রো" : "e.g. Wireless Neckband Pro"} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="price"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{bn ? "দাম (৳)" : "Price (৳)"}</FormLabel>
                    <FormControl>
                      <NumberInput placeholder="e.g. 1850" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="stock"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{bn ? "স্টক" : "Stock"}</FormLabel>
                    <FormControl>
                      <NumberInput placeholder="e.g. 25" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{bn ? "বিবরণ" : "Description"}</FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder="e.g. Bluetooth 5.3, ৪০ ঘণ্টা ব্যাটারি ব্যাকআপ, ENC mic, IPX5 water resistant" {...field} />
                  </FormControl>
                  <FormDescription>
                    {bn ? "কাস্টমারের প্রশ্নের উত্তর দিতে AI এই বিবরণ ব্যবহার করে।" : "The AI uses this to answer questions like “battery koto ghonta thake?”"}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="variants"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{bn ? "ভ্যারিয়েন্ট / নোট" : "Variants / notes"}</FormLabel>
                  <FormControl>
                    <Input placeholder={bn ? "যেমন: কালার: কালো, নীল | ওয়ারেন্টি: ৬ মাস" : "e.g. Colors: Black, Blue | Warranty: 6 months"} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="imageUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{bn ? "পণ্যের ছবি" : "Product image"}</FormLabel>
                  <FormControl>
                    <ImageUploader
                      kind="product"
                      lang={lang}
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      savedUrl={product?.imageUrl}
                      nameHint={form.watch("title")}
                      label={bn ? "পণ্যের ছবি আপলোড ও ক্রপ করুন" : "Upload & crop product image"}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between gap-4 space-y-0 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3">
                  <div className="space-y-0.5">
                    <FormLabel className="cursor-pointer">{bn ? "AI-এর কাছে দৃশ্যমান" : "Visible to the AI"}</FormLabel>
                    <FormDescription>
                      {bn ? "বন্ধ থাকলে AI কাস্টমারকে এই পণ্য দেখাবে না।" : "Hidden products are never offered to customers."}
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />
            </div>
            <DialogFooter className="shrink-0 border-t border-white/[0.08] bg-background/95 px-6 py-4">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {bn ? "বাতিল" : "Cancel"}
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
                {product ? (bn ? "সেভ করুন" : "Save changes") : bn ? "পণ্য যোগ করুন" : "Add product"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
