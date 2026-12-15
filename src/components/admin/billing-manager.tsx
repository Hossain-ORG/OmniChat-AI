"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Coins, Edit3, Loader2, Phone, Plus, Save, Trash2 } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { localDigits } from "@/lib/i18n";
import { formatMoney, formatNumber } from "@/lib/utils";
import { handleActionResult } from "@/lib/form-feedback";
import {
  makeBillingSettingsSchema,
  makeCreditPackageSchema,
  type BillingSettingsInput,
  type CreditPackageInput,
} from "@/lib/validations/billing";
import {
  deleteCreditPackageAction,
  saveBillingSettingsAction,
  upsertCreditPackageAction,
} from "@/server/actions/billing";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { NumberInput } from "@/components/shared/number-input";
import { toast } from "@/lib/toast";

export interface AdminPackageItem {
  id: string;
  name: string;
  amountBdt: number;
  credits: number;
  isActive: boolean;
  sortOrder: number;
}

export function BillingSettingsCard({
  bkashNumber,
  bkashNote,
  lang = "en",
}: {
  bkashNumber: string;
  bkashNote: string;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();

  const form = useForm<BillingSettingsInput>({
    resolver: zodResolver(makeBillingSettingsSchema(lang)),
    mode: "onChange",
    defaultValues: {
      bkashNumber,
      bkashNote,
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await saveBillingSettingsAction(values);
    if (handleActionResult(res, form)) {
      router.refresh();
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Phone className="h-4 w-4 text-pink-400" />
          {bn ? "বিকাশ Send Money সেটিংস" : "bKash Send Money settings"}
        </CardTitle>
        <CardDescription>
          {bn
            ? "মার্চেন্টরা ক্রেডিট কেনার সময় এই নম্বরে Send Money করে Transaction ID জমা দেবেন।"
            : "Merchants will Send Money to this bKash number and submit their Transaction ID."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="bkashNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{bn ? "বিকাশ নম্বর" : "bKash number"}</FormLabel>
                    <FormControl>
                      <Input placeholder="017XXXXXXXX" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="bkashNote"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{bn ? "নির্দেশনা / অ্যাকাউন্ট ধরন (ঐচ্ছিক)" : "Note / Account type (optional)"}</FormLabel>
                    <FormControl>
                      <Input placeholder={bn ? "যেমন: পার্সোনাল (শুধু Send Money)" : "e.g. Personal (Send Money only)"} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? <Loader2 className="animate-spin" /> : <Save />}
                {bn ? "নম্বর সেভ করুন" : "Save number"}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}

export function CreditPackagesCard({
  packages,
  lang = "en",
}: {
  packages: AdminPackageItem[];
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<AdminPackageItem | null>(null);
  const [confirmDeletePkg, setConfirmDeletePkg] = useState<AdminPackageItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const form = useForm<CreditPackageInput>({
    resolver: zodResolver(makeCreditPackageSchema(lang)),
    mode: "onChange",
    defaultValues: {
      name: "",
      amountBdt: Number.NaN,
      credits: Number.NaN,
      isActive: true,
      sortOrder: 0,
    },
  });

  function openCreate() {
    setEditing(null);
    form.reset({
      name: "",
      amountBdt: Number.NaN,
      credits: Number.NaN,
      isActive: true,
      sortOrder: packages.length,
    });
    setOpen(true);
  }

  function openEdit(pkg: AdminPackageItem) {
    setEditing(pkg);
    form.reset({
      id: pkg.id,
      name: pkg.name,
      amountBdt: pkg.amountBdt,
      credits: pkg.credits,
      isActive: pkg.isActive,
      sortOrder: pkg.sortOrder,
    });
    setOpen(true);
  }

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await upsertCreditPackageAction(values);
    if (handleActionResult(res, form)) {
      setOpen(false);
      router.refresh();
    }
  });

  async function handleConfirmDelete() {
    if (!confirmDeletePkg) return;
    const id = confirmDeletePkg.id;
    setDeletingId(id);
    try {
      const res = await deleteCreditPackageAction(id);
      if (res.ok) {
        toast.success(res.message);
        setConfirmDeletePkg(null);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <>
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Coins className="h-4 w-4 text-amber-400" />
              {bn ? "ক্রেডিট প্যাকেজসমূহ" : "Credit packages"}
            </CardTitle>
            <CardDescription>
              {bn ? "কত টাকায় কত ক্রেডিট পাওয়া যাবে তা এখান থেকে নির্ধারণ করুন।" : "Decide how many credits merchants get per BDT package."}
            </CardDescription>
          </div>
          <Button size="sm" onClick={openCreate}>
            <Plus /> {bn ? "নতুন প্যাকেজ" : "Add package"}
          </Button>
        </CardHeader>
        <CardContent>
          {packages.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-muted-foreground">
              {bn ? "এখনো কোনো প্যাকেজ তৈরি করা হয়নি।" : "No credit packages configured yet."}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {packages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-white">{pkg.name}</p>
                      <p className="mt-1 text-lg font-bold text-emerald-400 tabular-nums">{money(pkg.amountBdt)}</p>
                      <p className="text-xs text-slate-300 tabular-nums">
                        {n(pkg.credits)} {bn ? "ক্রেডিট" : "credits"}
                      </p>
                    </div>
                    <Badge variant={pkg.isActive ? "success" : "muted"}>
                      {pkg.isActive ? (bn ? "সক্রিয়" : "Active") : (bn ? "বন্ধ" : "Inactive")}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-end gap-1.5 border-t border-white/[0.06] pt-2.5">
                    <Button type="button" size="sm" variant="ghost" onClick={() => openEdit(pkg)}>
                      <Edit3 className="h-3.5 w-3.5" /> {bn ? "এডিট" : "Edit"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-rose-400 hover:text-rose-300"
                      disabled={deletingId === pkg.id}
                      onClick={() => setConfirmDeletePkg(pkg)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {bn ? "মুছুন" : "Delete"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[90vh] max-w-md flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
            <DialogTitle>
              {editing ? (bn ? "প্যাকেজ এডিট করুন" : "Edit credit package") : bn ? "নতুন ক্রেডিট প্যাকেজ" : "New credit package"}
            </DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
              <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "প্যাকেজের নাম" : "Package name"}</FormLabel>
                      <FormControl>
                        <Input placeholder={bn ? "যেমন: স্টার্টার প্যাক" : "e.g. Starter Pack"} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="amountBdt"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "মূল্য (টাকা)" : "Price (BDT)"}</FormLabel>
                        <FormControl>
                          <NumberInput min={1} placeholder={bn ? "যেমন: ৫০০" : "e.g. 500"} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="credits"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "ক্রেডিট সংখ্যা" : "Credits"}</FormLabel>
                        <FormControl>
                          <NumberInput min={1} placeholder={bn ? "যেমন: ৫০০" : "e.g. 500"} {...field} />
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
                    <FormItem className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-3.5 py-2.5">
                      <FormLabel className="cursor-pointer">{bn ? "মার্চেন্টদের জন্য সক্রিয়" : "Active for merchants"}</FormLabel>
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
                  {editing ? (bn ? "আপডেট করুন" : "Save changes") : bn ? "প্যাকেজ যোগ করুন" : "Create package"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(confirmDeletePkg)} onOpenChange={(next) => !next && !deletingId && setConfirmDeletePkg(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{bn ? "প্যাকেজটি মুছে ফেলবেন?" : "Delete credit package?"}</DialogTitle>
            <DialogDescription>
              {confirmDeletePkg
                ? bn
                  ? `আপনি কি "${confirmDeletePkg.name}" (${money(confirmDeletePkg.amountBdt)} · ${n(confirmDeletePkg.credits)} ক্রেডিট) প্যাকেজটি মুছে ফেলতে চান?`
                  : `Are you sure you want to delete "${confirmDeletePkg.name}" (${money(confirmDeletePkg.amountBdt)} · ${n(confirmDeletePkg.credits)} credits)?`
                : null}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmDeletePkg(null)} disabled={Boolean(deletingId)}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button type="button" variant="destructive" onClick={handleConfirmDelete} disabled={Boolean(deletingId)}>
              {deletingId && <Loader2 className="animate-spin" />}
              {bn ? "হ্যাঁ, মুছে ফেলুন" : "Yes, delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
