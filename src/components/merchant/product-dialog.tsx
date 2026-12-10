"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, Loader2, Plus, Trash2, X } from "lucide-react";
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
    category: product?.category ?? "",
    price: product?.price ?? Number.NaN,
    stock: product?.stock ?? 0,
    description: product?.description ?? "",
    imageUrl: product?.imageUrl ?? "",
    variants: product?.variants ?? "",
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

/** Create / edit a product in a dialog. Pass `product` to edit. */
export function ProductDialog({
  product,
  existingCategories = [],
  trigger,
  open: controlledOpen,
  onOpenChange,
  lang = "en",
}: {
  product?: Product;
  existingCategories?: string[];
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
                    <Textarea rows={3} maxCount={3000} placeholder="e.g. Bluetooth 5.3, ৪০ ঘণ্টা ব্যাটারি ব্যাকআপ, ENC mic, IPX5 water resistant" {...field} />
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
                  <FormLabel>{bn ? "ভ্যারিয়েন্ট" : "Variants"}</FormLabel>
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
