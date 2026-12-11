"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Plus } from "lucide-react";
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
import { handleActionResult, handleInvalidForm } from "@/lib/form-feedback";
import { withTopLoader } from "@/components/shared/top-loader";
import { localDigits, type Lang } from "@/lib/i18n";
import { formatMoney } from "@/lib/utils";
import { createManualBookingAction } from "@/server/actions/bookings";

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
    channelType: z.enum(["MESSENGER", "INSTAGRAM", "WEB"]),
    status: z.enum(["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"]),
  });
}

type ManualBookingFormValues = z.infer<ReturnType<typeof getManualBookingSchema>>;

export function ManualBookingDialog({
  services,
  lang,
}: {
  services: ManualBookingServiceOption[];
  lang: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [open, setOpen] = useState(false);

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

  const watchedServiceId = form.watch("serviceId");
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

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button disabled={services.length === 0}>
          <Plus className="h-4 w-4" />
          {bn ? "নতুন বুকিং" : "New booking"}
        </Button>
      </DialogTrigger>

      <DialogContent className="flex max-h-[90vh] max-w-xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
          <DialogTitle>{bn ? "ম্যানুয়াল বুকিং তৈরি করুন" : "Create manual booking"}</DialogTitle>
          <DialogDescription>
            {bn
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
                    <Select value={field.value} onValueChange={handleServiceChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={bn ? "সার্ভিস সিলেক্ট করুন" : "Select service"} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {services.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.title} — {localDigits(formatMoney(s.price), lang)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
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
                        <Input type="date" {...field} />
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
                        <Input placeholder={bn ? "যেমন: বিকাল ৪:০০ টা" : "e.g. 4:00 PM"} {...field} />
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
                    <FormLabel>{bn ? "ঠিকানা / লোকেশন" : "Location / Address"}</FormLabel>
                    <FormControl>
                      <Input placeholder={bn ? "যেমন: ধানমন্ডি, ঢাকা (ঐচ্ছিক)" : "e.g. Dhanmondi, Dhaka (optional)"} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid gap-4 sm:grid-cols-2">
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
                          <SelectItem value="WEB">{bn ? "সরাসরি / ওয়েব" : "Direct / Web"}</SelectItem>
                          <SelectItem value="MESSENGER">{bn ? "মেসেঞ্জার" : "Messenger"}</SelectItem>
                          <SelectItem value="INSTAGRAM">{bn ? "ইনস্টাগ্রাম" : "Instagram"}</SelectItem>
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
                        placeholder={bn ? "অতিরিক্ত কোনো তথ্য থাকলে লিখুন (ঐচ্ছিক)" : "Any extra notes (optional)"}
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
                {bn ? "বুকিং সেভ করুন" : "Save booking"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
