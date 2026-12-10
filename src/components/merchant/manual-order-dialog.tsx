"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, ChevronDown, Loader2, Plus, Search, Trash2 } from "lucide-react";
import type { ChannelType, DeliveryArea } from "@prisma/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { NumberInput } from "@/components/shared/number-input";
import { handleActionResult, handleInvalidForm } from "@/lib/form-feedback";
import { withTopLoader } from "@/components/shared/top-loader";
import { localDigits, type Lang } from "@/lib/i18n";
import { cn, formatMoney } from "@/lib/utils";
import { getCreateManualOrderSchema, type CreateManualOrderInput } from "@/lib/validations/order";
import { createManualOrderAction } from "@/server/actions/orders";

export interface ManualOrderProductOption {
  id: string;
  title: string;
  price: number;
  stock: number;
  variants: string | null;
}

interface VariantGroup {
  label: string;
  hasLabel: boolean;
  values: string[];
}

function parseVariantGroups(raw: string | null | undefined, bn: boolean): VariantGroup[] {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return [];
  const segments = trimmed.split("|").map((s) => s.trim()).filter(Boolean);
  const groups: VariantGroup[] = [];

  for (const seg of segments) {
    const colonIdx = seg.indexOf(":");
    if (colonIdx > 0) {
      const label = seg.slice(0, colonIdx).trim();
      const values = seg.slice(colonIdx + 1).split(",").map((v) => v.trim()).filter(Boolean);
      if (values.length > 0) groups.push({ label, hasLabel: true, values });
    } else {
      const values = seg.split(",").map((v) => v.trim()).filter(Boolean);
      if (values.length > 0) {
        groups.push({ label: bn ? "ভ্যারিয়েন্ট" : "Variant", hasLabel: false, values });
      }
    }
  }
  return groups;
}

function defaultVariantString(raw: string | null | undefined, bn: boolean): string {
  const groups = parseVariantGroups(raw, bn);
  return groups
    .map((g) => (g.values[0] ? (g.hasLabel ? `${g.label}: ${g.values[0]}` : g.values[0]) : ""))
    .filter(Boolean)
    .join(" | ");
}

function readSelectedGroupValue(variantStr: string, group: VariantGroup, groupIdx: number): string {
  const segments = variantStr.split("|").map((s) => s.trim()).filter(Boolean);
  if (group.hasLabel) {
    const match = segments.find((s) => s.toLowerCase().startsWith(`${group.label.toLowerCase()}:`));
    if (match) return match.slice(match.indexOf(":") + 1).trim();
  }
  return segments[groupIdx] ?? group.values[0] ?? "";
}

function updateGroupValueInVariantString(
  variantStr: string,
  groups: VariantGroup[],
  groupIdx: number,
  nextVal: string,
): string {
  return groups
    .map((g, idx) => {
      const chosen = idx === groupIdx ? nextVal : readSelectedGroupValue(variantStr, g, idx);
      if (!chosen) return "";
      return g.hasLabel ? `${g.label}: ${chosen}` : chosen;
    })
    .filter(Boolean)
    .join(" | ");
}

function ProductSearchSelect({
  products,
  value,
  onChange,
  currency,
  lang,
}: {
  products: ManualOrderProductOption[];
  value: string;
  onChange: (productId: string) => void;
  currency: string;
  lang: Lang;
}) {
  const bn = lang === "bn";
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onDocMouseDown(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => searchInputRef.current?.focus(), 0);
    } else {
      setQuery("");
    }
  }, [open]);

  const selected = products.find((p) => p.id === value);
  const q = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      q
        ? products.filter((p) => p.title.toLowerCase().includes(q) || String(p.price).includes(q))
        : products,
    [products, q],
  );

  return (
    <div ref={wrapRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-input bg-white/[0.03] px-3 py-2 text-left text-sm text-foreground transition hover:border-white/20 focus:outline-none focus:ring-2 focus:ring-ring"
      >
        <span className="min-w-0 flex-1 truncate">
          {selected
            ? `${selected.title} — ${localDigits(formatMoney(selected.price, currency), lang)} (${bn ? "স্টক" : "stock"}: ${localDigits(selected.stock, lang)})`
            : bn
              ? "পণ্য বেছে নিন..."
              : "Select product..."}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-xl border border-white/10 bg-[#121626] shadow-2xl">
          <div className="flex items-center gap-2 border-b border-white/[0.08] px-3 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={bn ? "পণ্যের নাম লিখে খুঁজুন…" : "Search product by name…"}
              className="w-full bg-transparent text-sm text-white placeholder:text-muted-foreground focus:outline-none"
            />
          </div>
          <div className="scrollbar-thin max-h-52 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-muted-foreground">
                {bn ? "কোনো পণ্য পাওয়া যায়নি" : "No matching products"}
              </p>
            ) : (
              filtered.map((p) => {
                const isSelected = p.id === value;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onChange(p.id);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition",
                      isSelected ? "bg-primary/20 text-white" : "text-slate-200 hover:bg-white/[0.06]",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {localDigits(formatMoney(p.price, currency), lang)} · {bn ? "স্টক" : "Stock"}: {localDigits(p.stock, lang)}
                      </p>
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function ManualOrderDialog({
  products,
  currency,
  defaultInsideDhaka,
  defaultOutsideDhaka,
  lang = "en",
}: {
  products: ManualOrderProductOption[];
  currency: string;
  defaultInsideDhaka: number;
  defaultOutsideDhaka: number;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const makeInitialItem = () => {
    const first = products[0];
    return {
      productId: first?.id ?? "",
      quantity: 1,
      variant: defaultVariantString(first?.variants, bn),
    };
  };

  const getDefaultValues = (): CreateManualOrderInput => ({
    customerName: "",
    phone: "",
    address: "",
    deliveryArea: "INSIDE_DHAKA",
    deliveryCharge: defaultInsideDhaka,
    channelType: "OTHERS",
    status: "PENDING",
    isTest: false,
    note: "",
    items: [makeInitialItem()],
  });

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const stockByProductId = useMemo(() => new Map(products.map((p) => [p.id, p.stock])), [products]);
  const schema = useMemo(() => getCreateManualOrderSchema(lang, stockByProductId), [lang, stockByProductId]);
  const form = useForm<CreateManualOrderInput>({
    resolver: zodResolver(schema),
    mode: "onChange",
    defaultValues: getDefaultValues(),
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });

  const watchedItems = useWatch({ control: form.control, name: "items" });
  const watchedDeliveryCharge = useWatch({ control: form.control, name: "deliveryCharge" });

  const summaryLines = useMemo(
    () =>
      (watchedItems ?? []).map((item) => {
        const p = productMap.get(item.productId);
        const qty = Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : 1;
        const unitPrice = p?.price ?? 0;
        return {
          title: p?.title ?? (bn ? "পণ্য" : "Product"),
          variant: item.variant?.trim() || "",
          unitPrice,
          quantity: qty,
          lineTotal: unitPrice * qty,
        };
      }),
    [watchedItems, productMap, bn],
  );

  const subtotal = summaryLines.reduce((sum, l) => sum + l.lineTotal, 0);
  const safeDelivery =
    typeof watchedDeliveryCharge === "number" && Number.isFinite(watchedDeliveryCharge) && watchedDeliveryCharge >= 0
      ? watchedDeliveryCharge
      : 0;
  const total = subtotal + safeDelivery;

  const onSubmit = form.handleSubmit(
    async (values) => {
      const res = await withTopLoader(() => createManualOrderAction(values));
      if (handleActionResult(res, form)) {
        form.reset(getDefaultValues());
        setOpen(false);
        router.refresh();
      }
    },
    (errors) => handleInvalidForm(errors),
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          form.reset(getDefaultValues());
        }
      }}
    >
      <DialogTrigger asChild>
        <Button disabled={products.length === 0}>
          <Plus className="h-4 w-4" />
          {bn ? "নতুন অর্ডার" : "New order"}
        </Button>
      </DialogTrigger>

      <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
          <DialogTitle>{bn ? "ম্যানুয়াল অর্ডার তৈরি করুন" : "Create manual order"}</DialogTitle>
          <DialogDescription>
            {bn
              ? "কাস্টমারের তথ্য ও পণ্য দিয়ে সরাসরি অর্ডার এন্ট্রি করুন। স্টক অটোমেটিক সমন্বয় হবে।"
              : "Enter customer details and items to create an order directly. Product stock adjusts automatically."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden" noValidate>
            <div className="scrollbar-thin flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-6 py-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="customerName"
                  render={({ field }) => (
                    <FormItem className="min-w-0">
                      <FormLabel>{bn ? "কাস্টমারের নাম" : "Customer name"}</FormLabel>
                      <FormControl>
                        <Input placeholder={bn ? "যেমন: রাফি আহমেদ" : "e.g. Rafi Ahmed"} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem className="min-w-0">
                      <FormLabel>{bn ? "ফোন নম্বর" : "Phone number"}</FormLabel>
                      <FormControl>
                        <Input placeholder="017XXXXXXXX / +88017XXXXXXXX" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="address"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>{bn ? "ডেলিভারি ঠিকানা" : "Delivery address"}</FormLabel>
                    <FormControl>
                      <Input placeholder={bn ? "বাড়ি, রোড, এলাকা ও জেলা" : "House, road, area & district"} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="deliveryArea"
                  render={({ field }) => (
                    <FormItem className="min-w-0">
                      <FormLabel>{bn ? "ডেলিভারি এলাকা" : "Delivery area"}</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={(v) => {
                          const area = v as DeliveryArea;
                          field.onChange(area);
                          form.setValue("deliveryCharge", area === "INSIDE_DHAKA" ? defaultInsideDhaka : defaultOutsideDhaka, {
                            shouldValidate: true,
                          });
                        }}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="INSIDE_DHAKA">{bn ? "ঢাকার ভেতরে" : "Inside Dhaka"}</SelectItem>
                          <SelectItem value="OUTSIDE_DHAKA">{bn ? "ঢাকার বাইরে" : "Outside Dhaka"}</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="deliveryCharge"
                  render={({ field }) => (
                    <FormItem className="min-w-0">
                      <FormLabel>{bn ? "ডেলিভারি চার্জ" : "Delivery charge"}</FormLabel>
                      <FormControl>
                        <NumberInput min={0} value={field.value} onChange={field.onChange} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="channelType"
                  render={({ field }) => (
                    <FormItem className="min-w-0">
                      <FormLabel>{bn ? "মাধ্যম" : "Channel / Medium"}</FormLabel>
                      <Select value={field.value} onValueChange={(v) => field.onChange(v as ChannelType)}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="MESSENGER">Messenger</SelectItem>
                          <SelectItem value="INSTAGRAM">Instagram</SelectItem>
                          <SelectItem value="WEB">{bn ? "ওয়েবসাইট" : "Website"}</SelectItem>
                          <SelectItem value="OTHERS">{bn ? "অন্যান্য" : "Others"}</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem className="min-w-0">
                      <FormLabel>{bn ? "অর্ডারের অবস্থা" : "Order status"}</FormLabel>
                      <Select value={field.value} onValueChange={(v) => field.onChange(v as "PENDING" | "CONFIRMED")}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="PENDING">{bn ? "পেন্ডিং" : "Pending"}</SelectItem>
                          <SelectItem value="CONFIRMED">{bn ? "কনফার্মড" : "Confirmed"}</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <Label>{bn ? "পণ্যসমূহ" : "Products"}</Label>
                  <Button type="button" variant="outline" size="sm" onClick={() => append(makeInitialItem())}>
                    <Plus className="h-3.5 w-3.5" />
                    {bn ? "আরও পণ্য যোগ করুন" : "Add item"}
                  </Button>
                </div>

                <div className="space-y-3">
                  {fields.map((rowField, idx) => {
                    const row = watchedItems?.[idx];
                    const selected = row ? productMap.get(row.productId) : undefined;
                    const variantGroups = parseVariantGroups(selected?.variants, bn);
                    return (
                      <div key={rowField.id} className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-muted-foreground">
                            {bn ? `পণ্য #${localDigits(idx + 1, lang)}` : `Item #${idx + 1}`}
                          </span>
                          {fields.length > 1 && (
                            <button
                              type="button"
                              onClick={() => remove(idx)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-red-500/10 hover:text-red-400"
                              aria-label={bn ? "পণ্য মুছুন" : "Remove item"}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>

                        <FormField
                          control={form.control}
                          name={`items.${idx}.productId`}
                          render={({ field }) => (
                            <FormItem className="min-w-0">
                              <FormControl>
                                <ProductSearchSelect
                                  products={products}
                                  value={field.value}
                                  onChange={(pid) => {
                                    const nextProd = productMap.get(pid);
                                    field.onChange(pid);
                                    form.setValue(`items.${idx}.variant`, defaultVariantString(nextProd?.variants, bn), {
                                      shouldValidate: true,
                                    });
                                    void form.trigger(`items.${idx}.quantity`);
                                  }}
                                  currency={currency}
                                  lang={lang}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <div
                          className={cn(
                            "grid gap-3",
                            variantGroups.length === 0
                              ? "sm:grid-cols-1"
                              : variantGroups.length === 1
                                ? "sm:grid-cols-2"
                                : variantGroups.length === 2
                                  ? "sm:grid-cols-3"
                                  : variantGroups.length === 3
                                    ? "sm:grid-cols-4"
                                    : "sm:grid-cols-3",
                          )}
                        >
                          {variantGroups.map((group, gIdx) => {
                            const currentVariantStr = row?.variant ?? "";
                            const currentVal = readSelectedGroupValue(currentVariantStr, group, gIdx);
                            return (
                              <div key={gIdx} className="min-w-0 space-y-1">
                                <Label className="text-xs text-muted-foreground">{group.label}</Label>
                                <Select
                                  value={currentVal}
                                  onValueChange={(val) => {
                                    const nextVariant = updateGroupValueInVariantString(
                                      currentVariantStr,
                                      variantGroups,
                                      gIdx,
                                      val,
                                    );
                                    form.setValue(`items.${idx}.variant`, nextVariant, { shouldValidate: true });
                                  }}
                                >
                                  <SelectTrigger>
                                    <SelectValue placeholder={bn ? "বেছে নিন" : "Select"} />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {group.values.map((v) => (
                                      <SelectItem key={v} value={v}>
                                        {v}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            );
                          })}

                          <FormField
                            control={form.control}
                            name={`items.${idx}.quantity`}
                            render={({ field }) => (
                              <FormItem className="min-w-0">
                                <FormLabel className="text-xs text-muted-foreground">{bn ? "পরিমাণ" : "Quantity"}</FormLabel>
                                <FormControl>
                                  <NumberInput
                                    min={1}
                                    max={Math.max(1, selected?.stock ?? 100)}
                                    value={field.value}
                                    onChange={field.onChange}
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <FormField
                control={form.control}
                name="note"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>{bn ? "নোট (ঐচ্ছিক)" : "Note (optional)"}</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder={bn ? "কাস্টমারের বিশেষ কোনো নির্দেশনা থাকলে লিখুন…" : "Optional delivery or order note…"}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 text-sm">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {bn ? "হিসাবের বিবরণ" : "Order summary"}
                </p>
                <div className="space-y-1.5 border-b border-white/[0.08] pb-2.5">
                  {summaryLines.map((line, i) => (
                    <div key={i} className="flex items-start justify-between gap-3 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-slate-200">
                          {line.title}
                          {line.variant ? <span className="text-muted-foreground"> ({line.variant})</span> : null}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {localDigits(formatMoney(line.unitPrice, currency), lang)} × {localDigits(line.quantity, lang)}
                        </p>
                      </div>
                      <span className="shrink-0 font-medium tabular-nums text-slate-200">
                        {localDigits(formatMoney(line.lineTotal, currency), lang)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>{bn ? "সাবটোটাল" : "Subtotal"}</span>
                    <span className="tabular-nums">{localDigits(formatMoney(subtotal, currency), lang)}</span>
                  </div>
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>{bn ? "ডেলিভারি চার্জ" : "Delivery charge"}</span>
                    <span className="tabular-nums">{localDigits(formatMoney(safeDelivery, currency), lang)}</span>
                  </div>
                  <div className="flex justify-between border-t border-white/[0.08] pt-2 font-semibold text-white">
                    <span>{bn ? "সর্বমোট" : "Total"}</span>
                    <span className="tabular-nums">{localDigits(formatMoney(total, currency), lang)}</span>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="shrink-0 border-t border-white/[0.08] bg-card px-6 py-4">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={form.formState.isSubmitting}>
                {bn ? "বাতিল" : "Cancel"}
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting || products.length === 0}>
                {form.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {bn ? "অর্ডার তৈরি করুন" : "Create order"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
