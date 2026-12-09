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
import { handleActionResult } from "@/lib/form-feedback";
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
}: {
  product?: Product;
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const router = useRouter();
  const form = useForm<ProductInput>({ resolver: zodResolver(productSchema), defaultValues: toFormValues(product) });

  const onSubmit = form.handleSubmit(async (values) => {
    const result = product ? await updateProductAction({ ...values, id: product.id }) : await createProductAction(values);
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
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{product ? "Edit product" : "Add a product"}</DialogTitle>
          <DialogDescription>Active products are the AI&apos;s knowledge base — it quotes these prices and checks this stock.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Product title</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Wireless Neckband Pro" {...field} />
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
                    <FormLabel>Price (৳)</FormLabel>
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
                    <FormLabel>Stock</FormLabel>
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
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder="e.g. Bluetooth 5.3, ৪০ ঘণ্টা ব্যাটারি ব্যাকআপ, ENC mic, IPX5 water resistant" {...field} />
                  </FormControl>
                  <FormDescription>The AI uses this to answer questions like “battery koto ghonta thake?”</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="variants"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Variants / notes</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Colors: Black, Blue | Warranty: 6 months" {...field} />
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
                    <FormLabel>Image URL</FormLabel>
                    <FormControl>
                      <Input type="url" placeholder="e.g. https://cdn.yourshop.com.bd/neckband.jpg" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between gap-4 rounded-lg border bg-slate-50/60 p-3">
                  <div className="space-y-1">
                    <FormLabel>Visible to the AI</FormLabel>
                    <FormDescription>Hidden products are never offered to customers.</FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
                {product ? "Save changes" : "Add product"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
