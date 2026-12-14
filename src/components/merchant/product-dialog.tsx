"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, Loader2, Plus, Trash2, X } from "lucide-react";
import type { Product } from "@prisma/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { NumberInput } from "@/components/shared/number-input";
import { ImageUploader } from "@/components/shared/image-uploader";
import { handleActionResult } from "@/lib/form-feedback";
import { withTopLoader } from "@/components/shared/top-loader";
import { localDigits, type Lang } from "@/lib/i18n";
import { productSchema, type ProductInput } from "@/lib/validations/product";
import { parseProductImages, parseVariantStocks } from "@/lib/product-variants";
import { createProductAction, updateProductAction } from "@/server/actions/products";

function toFormValues(product?: Product): ProductInput {
  const images = parseProductImages(product);
  const variantStocks = parseVariantStocks(product?.variantStocks);
  return {
    title: product?.title ?? "",
    category: product?.category ?? "",
    price: product?.price ?? Number.NaN,
    stock: product?.stock ?? 0,
    description: product?.description ?? "",
    imageUrl: images[0]?.url ?? product?.imageUrl ?? "",
    images,
    variantStocks,
    variants: product?.variants ?? "",
    productUrl: product?.productUrl ?? "",
    isActive: product?.isActive ?? true,
  };
}

interface VariantRow {
  label: string;
  values: string[];
}

function parseVariantsString(raw: string): VariantRow[] {
  const trimmed = raw.trim();
  if (!trimmed) return [{ label: "", values: [] }];

  const segments = trimmed.split("|").map((s) => s.trim()).filter(Boolean);
  const allHaveLabels = segments.length > 0 && segments.every((s) => s.includes(":"));

  if (allHaveLabels) {
    return segments.map((seg) => {
      const idx = seg.indexOf(":");
      const label = seg.slice(0, idx).trim();
      const values = seg
        .slice(idx + 1)
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
      return { label, values };
    });
  }

  // Legacy single-group or pipe-separated values (e.g. "M | L | XL" or "Jet Black, Coffee")
  const values = trimmed
    .split(/[,|]+/)
    .map((v) => v.trim())
    .filter(Boolean);
  return [{ label: "", values }];
}

function serializeVariantRows(rows: VariantRow[]): string {
  return rows
    .map((r) => {
      const vals = r.values.map((v) => v.trim()).filter(Boolean);
      if (vals.length === 0) return "";
      const lbl = r.label.trim();
      return lbl ? `${lbl}: ${vals.join(", ")}` : vals.join(", ");
    })
    .filter(Boolean)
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
          placeholder={bn ? "যেমন: Hoodie, Kurti, Gadget (বা নিচে থেকে বেছে নিন)" : "e.g. Hoodie, Kurti, Gadget (or pick)"}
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

function VariantsBuilder({
  value,
  onChange,
  bn,
}: {
  value: string;
  onChange: (val: string) => void;
  bn: boolean;
}) {
  const [rows, setRows] = useState<VariantRow[]>(() => parseVariantsString(value));
  const [drafts, setDrafts] = useState<string[]>(() => parseVariantsString(value).map(() => ""));

  useEffect(() => {
    const parsed = parseVariantsString(value);
    if (serializeVariantRows(parsed) !== serializeVariantRows(rows)) {
      setRows(parsed);
      setDrafts(parsed.map(() => ""));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  function commitRows(nextRows: VariantRow[], nextDrafts?: string[]) {
    setRows(nextRows);
    if (nextDrafts) setDrafts(nextDrafts);
    onChange(serializeVariantRows(nextRows));
  }

  function addTagsFromInput(idx: number, rawInput: string) {
    const parts = rawInput
      .split(/[,|]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    const existing = rows[idx]?.values ?? [];
    const merged = [...existing];
    for (const p of parts) {
      if (!merged.some((e) => e.toLowerCase() === p.toLowerCase())) {
        merged.push(p);
      }
    }
    const nextRows = rows.map((r, i) => (i === idx ? { ...r, values: merged } : r));
    const nextDrafts = drafts.map((d, i) => (i === idx ? "" : d));
    commitRows(nextRows, nextDrafts);
  }

  function removeTag(rowIdx: number, tagIdx: number) {
    const nextRows = rows.map((r, i) =>
      i === rowIdx ? { ...r, values: r.values.filter((_, j) => j !== tagIdx) } : r,
    );
    commitRows(nextRows);
  }

  return (
    <div className="space-y-3">
      {rows.map((row, idx) => (
        <div key={idx} className="flex flex-col gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 sm:flex-row sm:items-start">
          <Input
            value={row.label}
            onChange={(e) => {
              const nextRows = rows.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r));
              commitRows(nextRows);
            }}
            placeholder={bn ? "লেবেল (Color/Size)" : "Label (Color/Size)"}
            className="h-[42px] shrink-0 text-xs sm:w-36"
          />

          <div className="flex min-h-[42px] flex-1 flex-wrap items-center gap-1.5 rounded-lg border border-input bg-white/[0.03] px-2.5 py-1.5 focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/20">
            {row.values.map((tag, tagIdx) => (
              <span
                key={`${tag}-${tagIdx}`}
                className="inline-flex items-center gap-1 rounded-md border border-indigo-400/30 bg-indigo-500/15 px-2 py-0.5 text-xs font-medium text-indigo-100"
              >
                <span>{tag}</span>
                <button
                  type="button"
                  onClick={() => removeTag(idx, tagIdx)}
                  className="rounded text-indigo-300 hover:text-white"
                  aria-label={`Remove ${tag}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <input
              type="text"
              value={drafts[idx] ?? ""}
              onChange={(e) => {
                const val = e.target.value;
                if (val.includes(",") || val.includes("|")) {
                  addTagsFromInput(idx, val);
                } else {
                  setDrafts((prev) => prev.map((d, i) => (i === idx ? val : d)));
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addTagsFromInput(idx, drafts[idx] ?? "");
                } else if (e.key === "Backspace" && !(drafts[idx] ?? "") && row.values.length > 0) {
                  removeTag(idx, row.values.length - 1);
                }
              }}
              onBlur={() => {
                if ((drafts[idx] ?? "").trim()) {
                  addTagsFromInput(idx, drafts[idx] ?? "");
                }
              }}
              placeholder={
                row.values.length === 0
                  ? bn
                    ? "মান লিখুন ও কমা (,) বা | দিন — যেমন: Black, White"
                    : "Type values & press comma (,) or | — e.g. M, L, XL"
                  : bn
                    ? "আরো যোগ করুন…"
                    : "Add more…"
              }
              className="min-w-[120px] flex-1 bg-transparent py-0.5 text-xs text-white placeholder:text-muted-foreground/70 focus:outline-none"
            />
          </div>

          {rows.length > 1 && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-[42px] w-9 shrink-0 self-end text-rose-400 hover:bg-rose-500/15 hover:text-rose-300 sm:self-start"
              onClick={() => {
                const nextRows = rows.filter((_, i) => i !== idx);
                const nextDrafts = drafts.filter((_, i) => i !== idx);
                commitRows(nextRows, nextDrafts);
              }}
              aria-label={bn ? "ভ্যারিয়েন্ট মুছুন" : "Remove variant"}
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
        onClick={() => {
          commitRows([...rows, { label: "", values: [] }], [...drafts, ""]);
        }}
      >
        <Plus className="h-3.5 w-3.5" />
        {bn ? "আরেকটি ভ্যারিয়েন্ট যোগ করুন" : "Add another variant"}
      </Button>
    </div>
  );
}

function buildInitialPhotoStockRows(product?: Product): Array<Array<{ variant: string; stock?: number }>> {
  const images = parseProductImages(product);
  const vStocks = parseVariantStocks(product?.variantStocks);
  const used = new Set<number>();

  return images.map((img) => {
    if (img.variant) {
      const needle = img.variant.trim().toLowerCase();
      const matched: Array<{ variant: string; stock?: number }> = [];
      vStocks.forEach((vs, i) => {
        if (used.has(i)) return;
        const parts = vs.variant.split("·").map((p) => p.trim().toLowerCase());
        if (vs.variant.trim().toLowerCase() === needle || parts.includes(needle)) {
          used.add(i);
          matched.push({ variant: vs.variant, stock: vs.stock });
        }
      });
      if (matched.length > 0) return matched;
    }
    return [{ variant: img.variant ?? "", stock: img.stock }];
  });
}

function commonVariantPrefix(variants: string[]): string {
  const nonEmpty = variants.map((v) => v.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return "";
  if (nonEmpty.length === 1) return nonEmpty[0];
  const splitRows = nonEmpty.map((v) => v.split("·").map((p) => p.trim()).filter(Boolean));
  const common = splitRows[0].filter((part) =>
    splitRows.slice(1).every((row) => row.some((p) => p.toLowerCase() === part.toLowerCase())),
  );
  return common.length > 0 ? common.join(" · ") : nonEmpty[0];
}

export function ProductForm({
  product,
  existingCategories = [],
  lang = "en",
  onSuccess,
  onCancelHref = "/dashboard/products",
}: {
  product?: Product;
  existingCategories?: string[];
  lang?: Lang;
  onSuccess?: () => void;
  onCancelHref?: string;
}) {
  const bn = lang === "bn";
  const [confirmRemoveIdx, setConfirmRemoveIdx] = useState<number | null>(null);
  const [photoVariantMode, setPhotoVariantMode] = useState(
    () =>
      parseProductImages(product).some((img) => Boolean(img.variant) || typeof img.stock === "number") ||
      parseVariantStocks(product?.variantStocks).length > 0,
  );
  const [photoStockRows, setPhotoStockRows] = useState<Array<Array<{ variant: string; stock?: number }>>>(() =>
    buildInitialPhotoStockRows(product),
  );
  const router = useRouter();
  const form = useForm<ProductInput>({ resolver: zodResolver(productSchema), mode: "onChange", defaultValues: toFormValues(product) });
  const watchedImages = form.watch("images") ?? [];
  const hasImageStocks = watchedImages.some((img) => typeof img.stock === "number" && Number.isFinite(img.stock));
  const variantGroups = parseVariantsString(form.watch("variants") ?? "").filter((g) => g.values.length > 0);

  function syncImagesAndPhotoRows(
    nextImages: Array<{ url: string; variant?: string; stock?: number }>,
    nextRows: Array<Array<{ variant: string; stock?: number }>>,
  ) {
    setPhotoStockRows(nextRows);
    const enrichedImages = nextImages.map((img, i) => {
      const rows = nextRows[i] ?? [{ variant: img.variant ?? "", stock: img.stock }];
      const variantTag = commonVariantPrefix(rows.map((r) => r.variant));
      const hasAnyStock = rows.some((r) => typeof r.stock === "number" && Number.isFinite(r.stock));
      const stockSum = hasAnyStock
        ? rows.reduce(
            (sum, r) => sum + (typeof r.stock === "number" && Number.isFinite(r.stock) ? Math.max(0, Math.floor(r.stock)) : 0),
            0,
          )
        : undefined;
      return {
        url: img.url,
        ...(variantTag ? { variant: variantTag } : {}),
        ...(stockSum !== undefined ? { stock: stockSum } : {}),
      };
    });

    form.setValue("images", enrichedImages, { shouldValidate: true });
    form.setValue("imageUrl", enrichedImages[0]?.url ?? "", { shouldValidate: true });

    const derivedStocks = nextRows
      .flat()
      .filter((r) => r.variant.trim() && typeof r.stock === "number" && Number.isFinite(r.stock))
      .map((r) => ({ variant: r.variant.trim(), stock: Math.max(0, Math.floor(r.stock!)) }));
    form.setValue("variantStocks", derivedStocks, { shouldValidate: true });

    if (enrichedImages.some((img) => typeof img.stock === "number" && Number.isFinite(img.stock))) {
      const sum = enrichedImages.reduce(
        (acc, img) => acc + (typeof img.stock === "number" && Number.isFinite(img.stock) ? img.stock : 0),
        0,
      );
      form.setValue("stock", sum, { shouldValidate: true });
    }
  }

  function renderVariantAndStockGrid(
    currentVariant: string,
    currentStock: number | undefined,
    onChangeVariant: (next: string) => void,
    onChangeStock: (next: number | undefined) => void,
  ) {
    const parts = currentVariant
      .split("·")
      .map((p) => p.trim())
      .filter(Boolean);

    const selectedByGroup = variantGroups.map(
      (g) => g.values.find((v) => parts.some((p) => p.toLowerCase() === v.toLowerCase())) ?? "",
    );

    const variantNodes =
      variantGroups.length === 0 && currentVariant
        ? [
            <Input
              key="raw-variant"
              value={currentVariant}
              onChange={(e) => onChangeVariant(e.target.value)}
              placeholder={bn ? "ভ্যারিয়েন্ট" : "Variant"}
              className="h-8 w-full min-w-0 text-xs"
            />,
          ]
        : variantGroups.map((g, gIdx) => {
            const val = selectedByGroup[gIdx] || "__NONE__";
            const placeholder = g.label || (bn ? `ভ্যারিয়েন্ট ${gIdx + 1}` : `Variant ${gIdx + 1}`);
            return (
              <Select
                key={`${g.label}-${gIdx}`}
                value={val}
                onValueChange={(picked) => {
                  const nextSelected = [...selectedByGroup];
                  nextSelected[gIdx] = picked === "__NONE__" ? "" : picked;
                  onChangeVariant(nextSelected.filter(Boolean).join(" · "));
                }}
              >
                <SelectTrigger className="h-8 w-full min-w-0 px-2 text-xs">
                  <SelectValue placeholder={placeholder} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__NONE__">{placeholder}</SelectItem>
                  {g.values.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            );
          });

    const allItems = [
      ...variantNodes,
      <NumberInput
        key="stock-input"
        min={0}
        value={typeof currentStock === "number" ? currentStock : Number.NaN}
        onChange={(val) => {
          onChangeStock(Number.isFinite(val) ? Math.max(0, Math.floor(val)) : undefined);
        }}
        placeholder={bn ? "স্টক" : "Stock"}
        className="h-8 w-full min-w-0 text-xs"
      />,
    ];

    const total = allItems.length;
    const getSpanClass = (idx: number) => {
      if (total === 1) return "col-span-6";
      if (total === 2) return "col-span-3";
      if (total === 3) return "col-span-2";
      if (total === 4) return "col-span-3";
      // 5+ items: 3 per row (col-span-2), and last row stretches evenly across 6 cols
      const remainder = total % 3;
      if (remainder === 1 && idx === total - 1) return "col-span-6";
      if (remainder === 2 && idx >= total - 2) return "col-span-3";
      return "col-span-2";
    };

    return (
      <div className="grid min-w-0 flex-1 grid-cols-6 gap-1.5">
        {allItems.map((node, idx) => (
          <div key={idx} className={`min-w-0 ${getSpanClass(idx)}`}>
            {node}
          </div>
        ))}
      </div>
    );
  }

  const onSubmit = form.handleSubmit(async (values) => {
    const result = await withTopLoader(() => (product ? updateProductAction({ ...values, id: product.id }) : createProductAction(values)));
    if (handleActionResult(result, form)) {
      if (onSuccess) {
        onSuccess();
      } else {
        router.push("/dashboard/products");
        router.refresh();
      }
    }
  });

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="space-y-6" noValidate>
        <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
          {/* Left column: Basic Info, Variants & Stock */}
          <div className="space-y-6">
            <Card>
              <CardContent className="space-y-4 pt-6">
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
                <FormField
                  control={form.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "ক্যাটাগরি (ঐচ্ছিক)" : "Category (optional)"}</FormLabel>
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
                        <FormLabel>{bn ? "দাম (৳)" : "Price (৳)"}</FormLabel>
                        <FormControl>
                          <NumberInput placeholder="e.g. 1850" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {!hasImageStocks ? (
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
                  ) : (
                    <div className="flex flex-col justify-end">
                      <p className="mb-2 text-sm font-medium leading-none text-white">{bn ? "মোট স্টক" : "Total stock"}</p>
                      <div className="flex h-10 items-center justify-between rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 text-sm">
                        <span className="font-semibold text-emerald-300 tabular-nums">
                          {localDigits(
                            watchedImages.reduce(
                              (sum, item) =>
                                sum + (typeof item.stock === "number" && Number.isFinite(item.stock) ? item.stock : 0),
                              0,
                            ),
                            lang,
                          )}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {bn ? "ছবির পরিমাণ থেকে হিসাবকৃত" : "From image quantities"}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => {
                    const descLen = (field.value ?? "").length;
                    const isOver = descLen > 3000;
                    const isNear = !isOver && descLen >= 2700;
                    return (
                      <FormItem>
                        <FormLabel>{bn ? "বিবরণ" : "Description"}</FormLabel>
                        <FormControl>
                          <Textarea
                            rows={4}
                            showCount={false}
                            placeholder="e.g. Bluetooth 5.3, ৪০ ঘণ্টা ব্যাটারি ব্যাকআপ, ENC mic, IPX5 water resistant"
                            {...field}
                          />
                        </FormControl>
                        <div className="flex items-center justify-between gap-3">
                          <FormDescription>
                            {bn ? "কাস্টমারের প্রশ্নের উত্তর দিতে AI এই বিবরণ ব্যবহার করে।" : "The AI uses this to answer questions like “battery koto ghonta thake?”"}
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
                <FormField
                  control={form.control}
                  name="productUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "ওয়েবসাইটে পণ্যের লিংক (ঐচ্ছিক)" : "Product page link (optional)"}</FormLabel>
                      <FormControl>
                        <Input type="url" inputMode="url" placeholder="https://yourshop.com/product/..." {...field} value={field.value ?? ""} />
                      </FormControl>
                      <FormDescription>
                        {bn
                          ? "ওয়েবসাইট চ্যাটে প্রোডাক্ট কার্ডের “বিস্তারিত” বাটনে ক্লিক করলে কাস্টমার এই পেজে যাবে।"
                          : "Website chat product cards open this page when the customer taps “Details”."}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{bn ? "ভ্যারিয়েন্ট" : "Variants"}</CardTitle>
              </CardHeader>
              <CardContent>
                <FormField
                  control={form.control}
                  name="variants"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <VariantsBuilder value={field.value ?? ""} onChange={field.onChange} bn={bn} />
                      </FormControl>
                      <FormDescription>
                        {bn
                          ? "উদাহরণ: Label-এ Color লিখে Values-এ Black, White কমা বা | দিয়ে আলাদা করুন।"
                          : "e.g. Set Label to Color and type Black, White separated by comma or |."}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            <div className="flex items-center justify-start gap-3">
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
                {product ? (bn ? "সেভ করুন" : "Save changes") : bn ? "পণ্য যোগ করুন" : "Add product"}
              </Button>
              <Button type="button" variant="outline" asChild>
                <Link href={onCancelHref}>{bn ? "বাতিল" : "Cancel"}</Link>
              </Button>
            </div>
          </div>

          {/* Right column: Product Images & Visibility */}
          <div className="space-y-6">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-medium leading-none">
                      {bn ? "ছবি অনুযায়ী ভ্যারিয়েন্ট ও স্টক যোগ করবেন?" : "Add variant & stock per photo?"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {bn
                        ? "চালু করলে প্রতিটি ছবির সাথে আলাদা কালার/ভ্যারিয়েন্ট ও স্টক দিতে পারবেন, ফলে AI সঠিক ছবিসহ স্টক জানাতে পারবে।"
                        : "Turn on to tag each photo with its variant and stock so the AI can send matching photos and availability."}
                    </p>
                  </div>
                  <Switch
                    checked={photoVariantMode}
                    onCheckedChange={(checked) => {
                      setPhotoVariantMode(checked);
                      if (!checked && watchedImages.length > 0) {
                        syncImagesAndPhotoRows(
                          watchedImages.map(({ url }) => ({ url })),
                          watchedImages.map(() => [{ variant: "", stock: undefined }]),
                        );
                      }
                    }}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{bn ? "পণ্যের ছবি" : "Product images"}</CardTitle>
                <CardDescription>
                  {photoVariantMode
                    ? bn
                      ? "ছবি আপলোড করে প্রতিটি ছবির সাথে কালার/ভ্যারিয়েন্ট ও পরিমাণ দিন।"
                      : "Upload photos with optional variant tags and stock quantity."
                    : bn
                      ? "পণ্যের পরিষ্কার ছবি আপলোড করুন — কাস্টমার চাইলে AI এই ছবিগুলো পাঠাবে।"
                      : "Upload clear product photos — the AI sends these to customers when asked."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {watchedImages.length > 0 &&
                  (photoVariantMode ? (
                    <div className="space-y-3">
                      {watchedImages.map((img, idx) => {
                        const rows = photoStockRows[idx] ?? [{ variant: img.variant ?? "", stock: img.stock }];
                        const updateRow = (rIdx: number, patch: Partial<{ variant: string; stock?: number }>) => {
                          const nextRowsForImg = rows.map((r, ri) => (ri === rIdx ? { ...r, ...patch } : r));
                          const nextAllRows = watchedImages.map((item, i) =>
                            i === idx ? nextRowsForImg : (photoStockRows[i] ?? [{ variant: item.variant ?? "", stock: item.stock }]),
                          );
                          syncImagesAndPhotoRows(watchedImages, nextAllRows);
                        };
                        const addRowForPhoto = () => {
                          const baseParts = (rows[0]?.variant ?? "")
                            .split("·")
                            .map((p) => p.trim())
                            .filter(Boolean);
                          const carriedVariant =
                            variantGroups.length > 1
                              ? variantGroups
                                  .slice(0, -1)
                                  .map((g) => g.values.find((v) => baseParts.some((p) => p.toLowerCase() === v.toLowerCase())) ?? "")
                                  .filter(Boolean)
                                  .join(" · ")
                              : "";
                          const nextRowsForImg = [...rows, { variant: carriedVariant, stock: undefined }];
                          const nextAllRows = watchedImages.map((item, i) =>
                            i === idx ? nextRowsForImg : (photoStockRows[i] ?? [{ variant: item.variant ?? "", stock: item.stock }]),
                          );
                          syncImagesAndPhotoRows(watchedImages, nextAllRows);
                        };
                        const removeRowForPhoto = (rIdx: number) => {
                          const nextRowsForImg = rows.filter((_, ri) => ri !== rIdx);
                          const nextAllRows = watchedImages.map((item, i) =>
                            i === idx
                              ? nextRowsForImg.length > 0
                                ? nextRowsForImg
                                : [{ variant: "", stock: undefined }]
                              : (photoStockRows[i] ?? [{ variant: item.variant ?? "", stock: item.stock }]),
                          );
                          syncImagesAndPhotoRows(watchedImages, nextAllRows);
                        };

                        return (
                          <div key={`${img.url}-${idx}`} className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                            <div className="group relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-lg border border-white/10">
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
                            <div className="min-w-0 flex-1 space-y-2">
                              {rows.map((row, rIdx) => (
                                <div key={rIdx} className="flex items-start gap-1.5">
                                  {renderVariantAndStockGrid(
                                    row.variant,
                                    row.stock,
                                    (nextVal) => updateRow(rIdx, { variant: nextVal }),
                                    (nextStock) => updateRow(rIdx, { stock: nextStock }),
                                  )}
                                  {rows.length > 1 && (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      onClick={() => removeRowForPhoto(rIdx)}
                                      aria-label={bn ? "সারি সরান" : "Remove row"}
                                      className="h-8 w-7 shrink-0 text-slate-400 hover:bg-rose-500/10 hover:text-rose-300"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                </div>
                              ))}
                              {variantGroups.length > 0 && (
                                <button
                                  type="button"
                                  onClick={addRowForPhoto}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 transition hover:text-sky-300"
                                >
                                  <Plus className="h-3 w-3" />
                                  {bn ? "আরেকটি সাইজ/ভ্যারিয়েন্ট স্টক যোগ করুন" : "Add another size/variant stock"}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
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
                  ))}

                <ImageUploader
                  key={`uploader-${watchedImages.length}`}
                  kind="product"
                  lang={lang}
                  multiple
                  value=""
                  onChange={(url) => {
                    if (!url) return;
                    if (watchedImages.some((i) => i.url === url)) return;
                    syncImagesAndPhotoRows(
                      [...watchedImages, { url }],
                      [...photoStockRows, [{ variant: "", stock: undefined }]],
                    );
                  }}
                  onMultiChange={(urls) => {
                    const existing = new Set(watchedImages.map((i) => i.url));
                    const addedUrls = urls.filter((u) => u && !existing.has(u));
                    if (addedUrls.length === 0) return;
                    syncImagesAndPhotoRows(
                      [...watchedImages, ...addedUrls.map((url) => ({ url }))],
                      [...photoStockRows, ...addedUrls.map(() => [{ variant: "", stock: undefined }])],
                    );
                  }}
                  nameHint={form.watch("title")}
                  label={
                    watchedImages.length === 0
                      ? bn
                        ? "পণ্যের ছবি আপলোড ও ক্রপ করুন"
                        : "Upload & crop product image"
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
                          {bn ? "বন্ধ থাকলে AI কাস্টমারকে এই পণ্য দেখাবে না।" : "Hidden products are never offered to customers."}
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
              {bn
                ? "এই ছবিটি এবং এর সাথে যুক্ত পরিমাণ সরিয়ে ফেলা হবে।"
                : "This photo and its tagged stock quantity will be removed from the product."}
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
                  syncImagesAndPhotoRows(
                    watchedImages.filter((_, i) => i !== confirmRemoveIdx),
                    photoStockRows.filter((_, i) => i !== confirmRemoveIdx),
                  );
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
