"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check, ChevronDown, Loader2, Plus, Search, TriangleAlert } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { NumberInput } from "@/components/shared/number-input";
import { DatePicker } from "@/components/shared/date-picker";
import { TimePicker12h } from "@/components/shared/time-picker-12h";
import { handleActionResult, handleInvalidForm } from "@/lib/form-feedback";
import { withTopLoader } from "@/components/shared/top-loader";
import { localDigits, type Lang } from "@/lib/i18n";
import { cn, formatMoney } from "@/lib/utils";
import { createManualBookingAction, editBookingAction } from "@/server/actions/bookings";

function ServiceSearchSelect({
  services,
  value,
  onChange,
  lang,
}: {
  services: ManualBookingServiceOption[];
  value: string;
  onChange: (serviceId: string) => void;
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

  const selected = services.find((s) => s.id === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return services;
    return services.filter((s) => s.title.toLowerCase().includes(q));
  }, [services, query]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-input bg-white/[0.03] px-3 py-2 text-left text-sm text-slate-100 shadow-soft transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20"
      >
        <span className="truncate">
          {selected
            ? `${selected.title} — ${localDigits(formatMoney(selected.price), lang)}`
            : bn
              ? "সার্ভিস সিলেক্ট করুন"
              : "Select service"}
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-xl border border-white/10 bg-[#0d111d] shadow-2xl">
          <div className="border-b border-white/[0.08] p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={searchInputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={bn ? "সার্ভিস খুঁজুন…" : "Search service…"}
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>
          <div className="max-h-52 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                {bn ? "কোনো সার্ভিস পাওয়া যায়নি" : "No service found"}
              </p>
            ) : (
              filtered.map((s) => {
                const isSelected = s.id === value;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onChange(s.id);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-white/[0.06]",
                      isSelected && "bg-indigo-500/20 text-white",
                    )}
                  >
                    <span className="truncate">
                      {s.title} — {localDigits(formatMoney(s.price), lang)}
                    </span>
                    {isSelected && <Check className="h-4 w-4 shrink-0 text-indigo-400" />}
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

export interface ManualBookingServiceOption {
  id: string;
  title: string;
  price: number;
  duration: string | null;
  packages: string | null;
}

interface ParsedPackageOption {
  label: string;
  price: number | null;
}

function parsePackageOptions(raw: string | null | undefined): ParsedPackageOption[] {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return [];
  return trimmed
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((seg) => {
      const idx = seg.indexOf(":");
      if (idx === -1) return { label: seg, price: null };
      const label = seg.slice(0, idx).trim();
      const digits = seg.slice(idx + 1).replace(/[^\d]/g, "");
      const parsed = digits ? Number.parseInt(digits, 10) : NaN;
      return {
        label,
        price: Number.isFinite(parsed) && parsed >= 0 ? parsed : null,
      };
    })
    .filter((p) => p.label.length > 0);
}

function getManualBookingSchema(bn: boolean) {
  return z.object({
    serviceId: z.string().trim().min(1, bn ? "একটি সার্ভিস সিলেক্ট করুন" : "Select a service"),
    packageName: z.string().trim().max(120).optional().or(z.literal("")),
    price: z.coerce
      .number({ message: bn ? "সঠিক দাম লিখুন" : "Enter a valid price" })
      .int()
      .min(0, bn ? "দাম ০ বা তার বেশি হতে হবে" : "Price must be 0 or more"),
    customerName: z.string().trim().min(2, bn ? "কাস্টমারের নাম লিখুন" : "Customer name is required"),
    phone: z.string().trim().min(6, bn ? "সঠিক ফোন নম্বর লিখুন" : "Valid phone number is required").max(30),
    location: z.string().trim().max(300).optional().or(z.literal("")),
    preferredDate: z.string().trim().max(80).optional().or(z.literal("")),
    preferredTime: z.string().trim().max(80).optional().or(z.literal("")),
    note: z.string().trim().max(500).optional().or(z.literal("")),
    channelType: z.enum(["MESSENGER", "INSTAGRAM", "WEB", "OTHERS"]),
    status: z.enum(["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"]),
  });
}

export type ManualBookingFormValues = z.infer<ReturnType<typeof getManualBookingSchema>>;

export interface ManualBookingEdit {
  bookingId: string;
  bookingCode: string;
  previousPrice: number;
  values: ManualBookingFormValues;
}

export function ManualBookingDialog({
  services,
  lang,
  currency = "BDT",
  edit,
  open: controlledOpen,
  onOpenChange,
}: {
  services: ManualBookingServiceOption[];
  lang: Lang;
  currency?: string;
  /** When set, the dialog edits this booking instead of creating a new one. */
  edit?: ManualBookingEdit;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };
  const [pendingEdit, setPendingEdit] = useState<ManualBookingFormValues | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const schema = useMemo(() => getManualBookingSchema(bn), [bn]);
  const firstService = services[0];
  const firstPackages = useMemo(() => parsePackageOptions(firstService?.packages), [firstService]);

  const form = useForm<ManualBookingFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      serviceId: firstService?.id ?? "",
      packageName: firstPackages[0]?.label ?? "",
      price: firstPackages[0]?.price ?? firstService?.price ?? 0,
      customerName: "",
      phone: "",
      location: "",
      preferredDate: "",
      preferredTime: "",
      note: "",
      channelType: "WEB",
      status: "CONFIRMED",
    },
  });

  // A controlled edit dialog opens from outside, so load the booking's values each time it opens.
  useEffect(() => {
    if (edit && open) {
      form.reset({ ...edit.values });
      setPendingEdit(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, edit?.bookingId]);

  const watchedServiceId = form.watch("serviceId");
  const watchedPrice = form.watch("price");
  const selectedService = useMemo(
    () => services.find((s) => s.id === watchedServiceId) ?? firstService,
    [services, watchedServiceId, firstService],
  );
  const packageOptions = useMemo(
    () => parsePackageOptions(selectedService?.packages),
    [selectedService],
  );

  function handleServiceChange(nextServiceId: string) {
    const svc = services.find((s) => s.id === nextServiceId);
    form.setValue("serviceId", nextServiceId, { shouldValidate: true });
    if (!svc) return;
    const pkgs = parsePackageOptions(svc.packages);
    const firstPkg = pkgs[0];
    form.setValue("packageName", firstPkg?.label ?? "");
    form.setValue("price", firstPkg?.price ?? svc.price, { shouldValidate: true });
  }

  function handlePackageChange(nextPkgLabel: string) {
    form.setValue("packageName", nextPkgLabel);
    const pkg = packageOptions.find((p) => p.label === nextPkgLabel);
    if (pkg && pkg.price !== null) {
      form.setValue("price", pkg.price, { shouldValidate: true });
    }
  }

  const onSubmit = form.handleSubmit(
    async (values) => {
      if (edit) {
        // Edits never save directly: they go through the confirm modal first.
        setPendingEdit(values);
        return;
      }
      const res = await withTopLoader(() => createManualBookingAction(values));
      if (handleActionResult(res, form)) {
        setOpen(false);
        form.reset({
          serviceId: firstService?.id ?? "",
          packageName: firstPackages[0]?.label ?? "",
          price: firstPackages[0]?.price ?? firstService?.price ?? 0,
          customerName: "",
          phone: "",
          location: "",
          preferredDate: "",
          preferredTime: "",
          note: "",
          channelType: "WEB",
          status: "CONFIRMED",
        });
        router.refresh();
      }
    },
    handleInvalidForm,
  );

  const confirmEdit = async () => {
    if (!edit || !pendingEdit) return;
    setSavingEdit(true);
    try {
      const { status: _status, ...rest } = pendingEdit;
      const res = await withTopLoader(() => editBookingAction(edit.bookingId, rest));
      setPendingEdit(null);
      if (handleActionResult(res, form)) {
        setOpen(false);
        router.refresh();
      }
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <>
    <Dialog open={open} onOpenChange={setOpen}>
      {!edit && (
      <DialogTrigger asChild>
        <Button disabled={services.length === 0}>
          <Plus className="h-4 w-4" />
          {bn ? "নতুন বুকিং" : "New booking"}
        </Button>
      </DialogTrigger>
      )}

      <DialogContent className="flex max-h-[90vh] max-w-xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
          <DialogTitle>
            {edit
              ? bn
                ? `বুকিং এডিট করুন ${edit.bookingCode}`
                : `Edit booking ${edit.bookingCode}`
              : bn
                ? "ম্যানুয়াল বুকিং তৈরি করুন"
                : "Create manual booking"}
          </DialogTitle>
          <DialogDescription>
            {edit
              ? bn
                ? "পরিবর্তন সেভ করার আগে একবার কনফার্ম করতে হবে। স্ট্যাটাস টেবিল থেকে আলাদাভাবে বদলান।"
                : "You will confirm once before the changes are saved. Change the status from the table."
              : bn
                ? "ফোন, মেসেঞ্জার বা সরাসরি আসা কাস্টমারের জন্য নিজেই বুকিং এন্ট্রি করুন।"
                : "Add a booking manually for walk-in, phone, or direct customers."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <FormField
                control={form.control}
                name="serviceId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{bn ? "সার্ভিস" : "Service"}</FormLabel>
                    <FormControl>
                      <ServiceSearchSelect
                        services={services}
                        value={field.value}
                        onChange={handleServiceChange}
                        lang={lang}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                {packageOptions.length > 0 && (
                  <FormField
                    control={form.control}
                    name="packageName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "প্যাকেজ" : "Package"}</FormLabel>
                        <Select value={field.value || ""} onValueChange={handlePackageChange}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder={bn ? "প্যাকেজ সিলেক্ট করুন" : "Select package"} />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {packageOptions.map((pkg) => (
                              <SelectItem key={pkg.label} value={pkg.label}>
                                {pkg.label}
                                {pkg.price !== null ? ` (${localDigits(formatMoney(pkg.price), lang)})` : ""}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}

                <FormField
                  control={form.control}
                  name="price"
                  render={({ field }) => (
                    <FormItem className={packageOptions.length === 0 ? "sm:col-span-2" : ""}>
                      <FormLabel>{bn ? "ফি / দাম (৳)" : "Fee / Price (BDT)"}</FormLabel>
                      <FormControl>
                        <NumberInput min={0} value={field.value} onChange={field.onChange} placeholder="1000" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="customerName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "কাস্টমারের নাম" : "Customer name"}</FormLabel>
                      <FormControl>
                        <Input placeholder={bn ? "যেমন: রাকিব হাসান" : "e.g. Rakib Hasan"} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "ফোন নম্বর" : "Phone"}</FormLabel>
                      <FormControl>
                        <Input placeholder="017XXXXXXXX" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="preferredDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "তারিখ" : "Preferred date"}</FormLabel>
                      <FormControl>
                        <DatePicker
                          value={field.value ?? ""}
                          onChange={field.onChange}
                          placeholder={bn ? "তারিখ সিলেক্ট করুন" : "Pick a date"}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="preferredTime"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "সময়" : "Preferred time"}</FormLabel>
                      <FormControl>
                        <TimePicker12h
                          value={field.value ?? ""}
                          onChange={field.onChange}
                          placeholder={bn ? "সময় সিলেক্ট করুন" : "Select time"}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="location"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{bn ? "ঠিকানা" : "Address"}</FormLabel>
                    <FormControl>
                      <Input placeholder={bn ? "যেমন: ধানমন্ডি, ঢাকা" : "e.g. Dhanmondi, Dhaka"} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className={edit ? "grid gap-4" : "grid gap-4 sm:grid-cols-2"}>
                <FormField
                  control={form.control}
                  name="channelType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "চ্যানেল" : "Channel"}</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="WEB">{bn ? "সরাসরি" : "Direct"}</SelectItem>
                          <SelectItem value="MESSENGER">{bn ? "মেসেঞ্জার" : "Messenger"}</SelectItem>
                          <SelectItem value="INSTAGRAM">{bn ? "ইনস্টাগ্রাম" : "Instagram"}</SelectItem>
                          <SelectItem value="OTHERS">{bn ? "অন্যান্য" : "Others"}</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {!edit && (
                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "স্ট্যাটাস" : "Status"}</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="CONFIRMED">{bn ? "কনফার্মড" : "Confirmed"}</SelectItem>
                          <SelectItem value="PENDING">{bn ? "পেন্ডিং" : "Pending"}</SelectItem>
                          <SelectItem value="COMPLETED">{bn ? "সম্পন্ন" : "Completed"}</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                )}
              </div>

              <FormField
                control={form.control}
                name="note"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{bn ? "নোট" : "Note"}</FormLabel>
                    <FormControl>
                      <Textarea
                        rows={2}
                        placeholder={bn ? "অতিরিক্ত কোনো তথ্য থাকলে লিখুন" : "Any extra notes"}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <DialogFooter className="shrink-0 border-t border-white/[0.08] px-6 py-4">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {bn ? "বাতিল" : "Cancel"}
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
                {edit ? (bn ? "পরিবর্তন সেভ করুন" : "Save changes") : bn ? "বুকিং সেভ করুন" : "Save booking"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>

    {edit && (
      <Dialog open={pendingEdit !== null} onOpenChange={(next) => !next && !savingEdit && setPendingEdit(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <TriangleAlert className="h-5 w-5 text-amber-400" />
              {bn ? "বুকিং আপডেট করবেন?" : "Update this booking?"}
            </DialogTitle>
            <DialogDescription>
              {bn ? `বুকিং ${edit.bookingCode}-এর তথ্য পরিবর্তন হবে।` : `Booking ${edit.bookingCode} will be changed.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <span>{bn ? "আগের ফি" : "Previous fee"}</span>
              <span className="tabular-nums">{localDigits(formatMoney(edit.previousPrice, currency), lang)}</span>
            </div>
            <div className="flex justify-between font-semibold text-white">
              <span>{bn ? "নতুন ফি" : "New fee"}</span>
              <span className="tabular-nums">
                {localDigits(formatMoney(Number(pendingEdit?.price ?? watchedPrice) || 0, currency), lang)}
              </span>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingEdit(null)} disabled={savingEdit}>
              {bn ? "না, ফিরে যান" : "No, go back"}
            </Button>
            <Button type="button" onClick={() => void confirmEdit()} disabled={savingEdit}>
              {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
              {bn ? "হ্যাঁ, আপডেট করুন" : "Yes, update"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )}
    </>
  );
}
