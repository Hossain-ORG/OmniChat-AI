"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Trash2 } from "lucide-react";
import type { Service } from "@prisma/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { NumberInput } from "@/components/shared/number-input";
import { ImageUploader } from "@/components/shared/image-uploader";
import { handleActionResult } from "@/lib/form-feedback";
import { withTopLoader } from "@/components/shared/top-loader";
import type { Lang } from "@/lib/i18n";
import { parseProductImages } from "@/lib/product-variants";
import { serviceSchema, type ServiceInput } from "@/lib/validations/service";
import { createServiceAction, updateServiceAction } from "@/server/actions/services";

function toFormValues(service?: Service): ServiceInput {
  const images = parseProductImages(service).map(({ url, variant }) => ({ url, ...(variant ? { variant } : {}) }));
  return {
    title: service?.title ?? "",
    category: service?.category ?? "",
    price: service?.price ?? 0,
    duration: service?.duration ?? "",
    packages: service?.packages ?? "",
    description: service?.description ?? "",
    imageUrl: images[0]?.url ?? service?.imageUrl ?? "",
    images,
    isActive: service?.isActive ?? true,
  };
}

export function ServiceForm({
  service,
  existingCategories = [],
  lang = "en",
  onCancelHref = "/dashboard/services",
}: {
  service?: Service;
  existingCategories?: string[];
  lang?: Lang;
  onCancelHref?: string;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [confirmRemoveIdx, setConfirmRemoveIdx] = useState<number | null>(null);
  const [customCategory, setCustomCategory] = useState(false);

  const form = useForm<ServiceInput>({
    resolver: zodResolver(serviceSchema),
    mode: "onChange",
    defaultValues: toFormValues(service),
  });

  const watchedImages = form.watch("images") ?? [];
  const categoryVal = form.watch("category") ?? "";
  const showCustomCategory = customCategory || (Boolean(categoryVal) && !existingCategories.includes(categoryVal));

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await withTopLoader(() =>
      service ? updateServiceAction({ ...values, id: service.id }) : createServiceAction(values),
    );
    if (handleActionResult(res, form)) {
      router.push("/dashboard/services");
      router.refresh();
    }
  });

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="space-y-6" noValidate>
        <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
          {/* Left column */}
          <div className="space-y-6">
            <Card>
              <CardContent className="space-y-4 pt-6">
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "সার্ভিসের নাম" : "Service title"}</FormLabel>
                      <FormControl>
                        <Input
                          placeholder={bn ? "যেমন: এসি মাস্টার সার্ভিসিং / ওয়েবসাইট ডিজাইন" : "e.g. AC Master Servicing / Website Design"}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "ক্যাটাগরি (ঐচ্ছিক)" : "Category (optional)"}</FormLabel>
                      {existingCategories.length > 0 && !showCustomCategory ? (
                        <Select
                          value={field.value || "__NONE__"}
                          onValueChange={(v) => {
                            if (v === "__CUSTOM__") {
                              setCustomCategory(true);
                              field.onChange("");
                            } else {
                              field.onChange(v === "__NONE__" ? "" : v);
                            }
                          }}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder={bn ? "ক্যাটাগরি বেছে নিন" : "Choose category"} />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="__NONE__">{bn ? "কোনো ক্যাটাগরি নেই" : "No category"}</SelectItem>
                            {existingCategories.map((c) => (
                              <SelectItem key={c} value={c}>
                                {c}
                              </SelectItem>
                            ))}
                            <SelectItem value="__CUSTOM__">{bn ? "+ নতুন ক্যাটাগরি লিখুন" : "+ Add new category"}</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : (
                        <div className="flex gap-2">
                          <FormControl>
                            <Input placeholder={bn ? "যেমন: হোম সার্ভিস, কনসাল্টেশন" : "e.g. Home Service, Consultation"} {...field} />
                          </FormControl>
                          {existingCategories.length > 0 && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setCustomCategory(false);
                                field.onChange("");
                              }}
                            >
                              {bn ? "তালিকা" : "List"}
                            </Button>
                          )}
                        </div>
                      )}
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
                        <FormLabel>{bn ? "ফি / দাম (৳)" : "Fee / Price (BDT)"}</FormLabel>
                        <FormControl>
                          <NumberInput min={0} value={field.value} onChange={field.onChange} placeholder="500" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="duration"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "সময়কাল (ঐচ্ছিক)" : "Duration (optional)"}</FormLabel>
                        <FormControl>
                          <Input placeholder={bn ? "যেমন: ৪৫ মিনিট / ৩ দিন" : "e.g. 45 mins / 3 days"} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="packages"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "প্যাকেজ / টায়ার (ঐচ্ছিক)" : "Packages / Tiers (optional)"}</FormLabel>
                      <FormControl>
                        <Input
                          placeholder={bn ? "যেমন: Basic: ৳500 | Standard: ৳1200 | Premium: ৳2500" : "e.g. Basic: 500 | Standard: 1200 | Premium: 2500"}
                          {...field}
                        />
                      </FormControl>
                      <FormDescription>
                        {bn
                          ? "একাধিক প্যাকেজ থাকলে | দিয়ে আলাদা করে লিখুন — AI কাস্টমারকে এগুলো জানাবে।"
                          : "Separate multiple tiers with | so the AI can quote package options."}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => {
                    const descLen = (field.value ?? "").length;
                    const isOver = descLen > 3000;
                    const isNear = !isOver && descLen >= 2700;
                    return (
                      <FormItem>
                        <FormLabel>{bn ? "বিস্তারিত বিবরণ" : "Description"}</FormLabel>
                        <FormControl>
                          <Textarea
                            rows={4}
                            showCount={false}
                            placeholder={
                              bn
                                ? "সার্ভিসে কী কী থাকছে, কীভাবে করা হয় এবং কাস্টমার কী কী সুবিধা পাবে তা লিখুন..."
                                : "Describe what's included in this service and how it works..."
                            }
                            {...field}
                          />
                        </FormControl>
                        <div className="flex items-center justify-between gap-3">
                          <FormDescription>
                            {bn ? "কাস্টমারের প্রশ্নের উত্তর দিতে AI এই বিবরণ ব্যবহার করে।" : "The AI uses this to answer customer inquiries."}
                          </FormDescription>
                          <span
                            className={`shrink-0 text-[11px] tabular-nums ${
                              isOver ? "font-medium text-rose-400" : isNear ? "text-amber-300" : "text-muted-foreground"
                            }`}
                          >
                            {descLen} / 3000
                          </span>
                        </div>
                        <FormMessage />
                      </FormItem>
                    );
                  }}
                />
              </CardContent>
            </Card>

            <div className="flex items-center justify-start gap-3">
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
                {service ? (bn ? "সেভ করুন" : "Save changes") : bn ? "সার্ভিস যোগ করুন" : "Add service"}
              </Button>
              <Button type="button" variant="outline" asChild>
                <Link href={onCancelHref}>{bn ? "বাতিল" : "Cancel"}</Link>
              </Button>
            </div>
          </div>

          {/* Right column: Portfolio / Sample images & Visibility */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>{bn ? "সার্ভিসের ছবি / পোর্টফোলিও" : "Service / Portfolio images"}</CardTitle>
                <CardDescription>
                  {bn
                    ? "কাজের স্যাম্পল বা সার্ভিস ব্যানার আপলোড করুন — কাস্টমার চাইলে AI এই ছবিগুলো পাঠাবে।"
                    : "Upload service banners or work samples — the AI sends these when customers ask."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {watchedImages.length > 0 && (
                  <div className="flex flex-wrap gap-3">
                    {watchedImages.map((img, idx) => (
                      <div
                        key={`${img.url}-${idx}`}
                        className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={img.url} alt="" className="h-full w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveIdx(idx)}
                          aria-label={bn ? "ছবি সরান" : "Remove image"}
                          className="absolute inset-0 flex items-center justify-center bg-black/65 text-rose-400 opacity-0 transition-opacity hover:text-rose-300 focus:opacity-100 group-hover:opacity-100"
                        >
                          <Trash2 className="h-5 w-5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <ImageUploader
                  key={`svc-uploader-${watchedImages.length}`}
                  kind="product"
                  lang={lang}
                  value=""
                  onChange={(url) => {
                    if (!url) return;
                    if (watchedImages.some((i) => i.url === url)) return;
                    const next = [...watchedImages, { url }];
                    form.setValue("images", next, { shouldValidate: true });
                    form.setValue("imageUrl", next[0]?.url ?? "", { shouldValidate: true });
                  }}
                  nameHint={form.watch("title")}
                  label={
                    watchedImages.length === 0
                      ? bn
                        ? "সার্ভিসের ছবি আপলোড ও ক্রপ করুন"
                        : "Upload & crop service image"
                      : bn
                        ? "আরও ছবি যোগ করুন"
                        : "Add another image"
                  }
                />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <FormField
                  control={form.control}
                  name="isActive"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between gap-4 space-y-0">
                      <div className="space-y-0.5">
                        <FormLabel className="cursor-pointer">{bn ? "AI-এর কাছে দৃশ্যমান" : "Visible to the AI"}</FormLabel>
                        <FormDescription>
                          {bn ? "বন্ধ থাকলে AI কাস্টমারকে এই সার্ভিস দেখাবে না।" : "Hidden services are never offered to customers."}
                        </FormDescription>
                      </div>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>
          </div>
        </div>
      </form>

      <Dialog open={confirmRemoveIdx !== null} onOpenChange={(open) => !open && setConfirmRemoveIdx(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{bn ? "ছবিটি সরিয়ে ফেলবেন?" : "Remove this image?"}</DialogTitle>
            <DialogDescription>
              {bn ? "এই ছবিটি সার্ভিস থেকে সরিয়ে ফেলা হবে।" : "This photo will be removed from the service."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmRemoveIdx(null)}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (confirmRemoveIdx !== null) {
                  const next = watchedImages.filter((_, i) => i !== confirmRemoveIdx);
                  form.setValue("images", next, { shouldValidate: true });
                  form.setValue("imageUrl", next[0]?.url ?? "", { shouldValidate: true });
                }
                setConfirmRemoveIdx(null);
              }}
            >
              {bn ? "হ্যাঁ, সরান" : "Yes, remove"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Form>
  );
}
