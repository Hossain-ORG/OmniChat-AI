"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, Loader2, Plus, Trash2 } from "lucide-react";
import type { Service } from "@prisma/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { NumberInput } from "@/components/shared/number-input";
import { ImageUploader } from "@/components/shared/image-uploader";
import { handleActionResult } from "@/lib/form-feedback";
import { withTopLoader } from "@/components/shared/top-loader";
import type { Lang } from "@/lib/i18n";
import { parseProductImages } from "@/lib/product-variants";
import { serviceSchema, type ServiceInput } from "@/lib/validations/service";
import { createServiceAction, updateServiceAction } from "@/server/actions/services";

interface PackageRow {
  label: string;
  amount: string;
}

function parsePackagesString(raw: string): PackageRow[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  return trimmed
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((seg) => {
      const idx = seg.indexOf(":");
      if (idx === -1) return { label: seg, amount: "" };
      const label = seg.slice(0, idx).trim();
      const amount = seg.slice(idx + 1).replace(/[^\d]/g, "");
      return { label, amount };
    });
}

function serializePackages(rows: PackageRow[]): string {
  return rows
    .map((r) => ({ label: r.label.trim(), amount: r.amount.trim() }))
    .filter((r) => r.label || r.amount)
    .map((r) => (r.amount ? `${r.label}: ${r.amount}` : r.label))
    .join(" | ");
}

function CategoryCombobox({
  value,
  onChange,
  suggestions,
  bn,
}: {
  value: string;
  onChange: (val: string) => void;
  suggestions: string[];
  bn: boolean;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const query = value.trim().toLowerCase();
  const filtered = suggestions.filter((s) => !query || s.toLowerCase().includes(query));
  const exactExists = suggestions.some((s) => s.toLowerCase() === query);

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative">
        <Input
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          placeholder={bn ? "যেমন: হোম সার্ভিস, কনসাল্টেশন (বা নিচে থেকে বেছে নিন)" : "e.g. Home Service, Consultation (or pick)"}
          className="pr-9"
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setOpen((o) => !o)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white"
          aria-label={bn ? "ক্যাটাগরি তালিকা" : "Toggle category suggestions"}
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>

      {open && (filtered.length > 0 || (query && !exactExists)) && (
        <div className="scrollbar-thin absolute z-50 mt-1.5 max-h-48 w-full overflow-y-auto rounded-xl border border-white/10 bg-[#0f1322] p-1 shadow-elevated">
          {filtered.map((item) => (
            <button
              key={item}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(item);
                setOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-slate-200 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <span>{item}</span>
              {item.toLowerCase() === query && <span className="text-[10px] text-indigo-300">✓</span>}
            </button>
          ))}
          {query && !exactExists && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(value.trim());
                setOpen(false);
              }}
              className="flex w-full items-center gap-1.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-indigo-300 transition-colors hover:bg-indigo-500/15"
            >
              <Plus className="h-3.5 w-3.5" />
              {bn ? `নতুন ক্যাটাগরি যোগ করুন: “${value.trim()}”` : `Use new category: “${value.trim()}”`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function PackagesBuilder({
  value,
  onChange,
  bn,
}: {
  value: string;
  onChange: (next: string) => void;
  bn: boolean;
}) {
  const [rows, setRows] = useState<PackageRow[]>(() => {
    const parsed = parsePackagesString(value);
    return parsed.length > 0 ? parsed : [{ label: "", amount: "" }];
  });

  function commitRows(nextRows: PackageRow[]) {
    setRows(nextRows);
    onChange(serializePackages(nextRows));
  }

  return (
    <div className="space-y-2.5">
      {rows.map((row, idx) => (
        <div key={idx} className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-2.5">
          <Input
            value={row.label}
            onChange={(e) => {
              const next = rows.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r));
              commitRows(next);
            }}
            placeholder={bn ? "Label (যেমন: Basic, Standard)" : "Label (e.g. Basic, Standard)"}
            className="h-9 flex-1 text-xs"
          />
          <NumberInput
            min={0}
            value={row.amount ? Number(row.amount) : Number.NaN}
            onChange={(val) => {
              const next = rows.map((r, i) =>
                i === idx ? { ...r, amount: Number.isFinite(val) ? String(Math.max(0, Math.floor(val))) : "" } : r,
              );
              commitRows(next);
            }}
            placeholder={bn ? "দাম (৳)" : "Amount (৳)"}
            className="h-9 w-32 shrink-0 text-xs"
          />
          {(rows.length > 1 || row.label || row.amount) && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => {
                if (rows.length === 1) {
                  commitRows([{ label: "", amount: "" }]);
                } else {
                  commitRows(rows.filter((_, i) => i !== idx));
                }
              }}
              className="h-9 w-8 shrink-0 text-rose-400 hover:bg-rose-500/15 hover:text-rose-300"
              aria-label={bn ? "প্যাকেজ মুছুন" : "Remove package"}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      ))}

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full gap-1.5 border-dashed border-white/15 bg-white/[0.02] text-xs text-slate-300 hover:bg-white/[0.05] hover:text-white"
        onClick={() => commitRows([...rows, { label: "", amount: "" }])}
      >
        <Plus className="h-3.5 w-3.5" />
        {bn ? "আরেকটি প্যাকেজ যোগ করুন" : "Add another package"}
      </Button>
    </div>
  );
}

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

  const form = useForm<ServiceInput>({
    resolver: zodResolver(serviceSchema),
    mode: "onChange",
    defaultValues: toFormValues(service),
  });

  const watchedImages = form.watch("images") ?? [];
  const watchedPackages = form.watch("packages") ?? "";
  const pkgPrices = parsePackagesString(watchedPackages)
    .filter((p) => p.amount !== "")
    .map((p) => Number(p.amount))
    .filter((n) => Number.isFinite(n) && n >= 0);
  const hasPackagePrices = pkgPrices.length > 0;
  const minPackagePrice = hasPackagePrices ? Math.min(...pkgPrices) : null;

  useEffect(() => {
    if (minPackagePrice !== null && form.getValues("price") !== minPackagePrice) {
      form.setValue("price", minPackagePrice, { shouldValidate: true });
    }
  }, [minPackagePrice, form]);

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
                      <FormLabel>{bn ? "ক্যাটাগরি" : "Category"}</FormLabel>
                      <FormControl>
                        <CategoryCombobox
                          value={field.value ?? ""}
                          onChange={field.onChange}
                          suggestions={existingCategories}
                          bn={bn}
                        />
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
                        <FormLabel>{bn ? "ফি / দাম (৳)" : "Fee / Price (BDT)"}</FormLabel>
                        <FormControl>
                          {hasPackagePrices ? (
                            <Input
                              disabled
                              value=""
                              placeholder={bn ? "প্যাকেজ থেকে দাম নেবে" : "Taken from packages"}
                            />
                          ) : (
                            <NumberInput min={0} value={field.value} onChange={field.onChange} placeholder="500" />
                          )}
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
                        <FormLabel>{bn ? "সময়কাল" : "Duration"}</FormLabel>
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
                      <FormLabel>{bn ? "প্যাকেজ" : "Packages"}</FormLabel>
                      <FormControl>
                        <PackagesBuilder value={field.value ?? ""} onChange={field.onChange} bn={bn} />
                      </FormControl>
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
                  multiple
                  value=""
                  onChange={(url) => {
                    if (!url) return;
                    if (watchedImages.some((i) => i.url === url)) return;
                    const next = [...watchedImages, { url }];
                    form.setValue("images", next, { shouldValidate: true });
                    form.setValue("imageUrl", next[0]?.url ?? "", { shouldValidate: true });
                  }}
                  onMultiChange={(urls) => {
                    const existing = new Set(watchedImages.map((i) => i.url));
                    const added = urls.filter((u) => u && !existing.has(u)).map((url) => ({ url }));
                    if (added.length === 0) return;
                    const next = [...watchedImages, ...added];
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
