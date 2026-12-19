"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@/lib/toast";
import { Bell, Bot, Briefcase, CalendarCheck, Clock, Gauge, Image as ImageIcon, MessageSquareText, Mic, MousePointerClick, PackageCheck, Reply, Send, ShieldAlert, Smile, Store, ThumbsUp, Truck } from "lucide-react";
import { NOTIFICATION_LABELS, NOTIFICATION_TYPES } from "@/lib/notification-prefs";
import { MODERATION_CHECKS_PER_CREDIT } from "@/lib/credit-costs";
import type { Workspace } from "@prisma/client";
import type { Lang } from "@/lib/i18n";
import { localDigits } from "@/lib/i18n";
import { CREDIT_COSTS } from "@/lib/credit-costs";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MarkdownTextarea } from "@/components/shared/markdown-textarea";
import { Switch } from "@/components/ui/switch";
import { SwitchRow } from "@/components/ui/switch-row";
import { NOTIFICATION_ICONS } from "@/components/shared/notification-icons";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NumberInput } from "@/components/shared/number-input";
import { ImageUploader } from "@/components/shared/image-uploader";
import { TimePicker12h } from "@/components/shared/time-picker-12h";
import { withTopLoader } from "@/components/shared/top-loader";
import { handleActionResult, handleInvalidForm } from "@/lib/form-feedback";
import { SETTINGS_TEXT_MAX, SHORT_TEXT_MAX, getSettingsSchema, type SettingsInput } from "@/lib/validations/settings";
import { updateSettingsAction } from "@/server/actions/settings";
import { offerEndToDateInput } from "@/lib/delivery";
import { CARD_BUTTON_TEXT_MAX, DEFAULT_PRODUCT_CARD_BUTTON, DEFAULT_SERVICE_CARD_BUTTON } from "@/lib/card-buttons";
import { DeliveryOfferFields } from "@/components/merchant/delivery-offer-fields";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { SaveBar } from "@/components/shared/save-bar";
import { QuietHoursFields, type QuietHoursValues } from "@/components/shared/quiet-hours-fields";
import { TimeRangeField } from "@/components/shared/time-range-field";
import { quietHoursFormValues } from "@/lib/quiet-hours";
import { formatClock, minutesToTime, timeToMinutes } from "@/lib/schedule";

type TabKey = "profile" | "delivery" | "support" | "comments" | "notifications";

const FIELD_TAB: Record<string, TabKey> = {
  logoUrl: "profile",
  name: "profile",
  businessType: "profile",
  customerTone: "profile",
  language: "profile",
  businessDescription: "profile",
  deliveryChargeInsideDhaka: "delivery",
  deliveryTimeInsideDhaka: "delivery",
  deliveryChargeOutsideDhaka: "delivery",
  deliveryTimeOutsideDhaka: "delivery",
  deliveryOfferTitle: "delivery",
  deliveryDiscountType: "delivery",
  deliveryDiscount: "delivery",
  deliveryDiscountEndsAt: "delivery",
  paymentPolicy: "delivery",
  returnPolicy: "delivery",
  supportPhone: "support",
  fallbackMessage: "support",
  aiEnabled: "support",
  aiInstructions: "support",
  commentPublicReply: "comments",
  commentReplyTemplate: "comments",
  commentInboxMessage: "comments",
  commentReplyCasual: "comments",
  commentInfoInReply: "comments",
  commentLike: "comments",
  commentAutoHide: "comments",
  aiReadImages: "support",
  aiReadVoice: "support",
  aiCanEditOrders: "support",
  aiCanEditBookings: "support",
  orderChangeHandoffMessage: "support",
  productCardButton: "support",
  productCardButtonText: "support",
  serviceCardButton: "support",
  serviceCardButtonText: "support",
  mutedNotifications: "notifications",
  aiHoursEnabled: "support",
  aiHoursStart: "support",
  aiHoursEnd: "support",
  offHoursMessage: "support",
  dailyCreditLimit: "support",
  lowCreditThreshold: "support",
  quietHoursEnabled: "notifications",
  quietHoursStart: "notifications",
  quietHoursEnd: "notifications",
};

const TAB_KEYS: readonly TabKey[] = ["profile", "delivery", "support", "comments", "notifications"];

export function SettingsForm({
  workspace,
  lang,
  quietHours,
  canChangeBusinessType = true,
  readOnly = false,
}: {
  workspace: Workspace;
  lang: Lang;
  /** This member's own quiet hours (per member, like the notification mutes). */
  quietHours: { quietHoursStart: number | null; quietHoursEnd: number | null };
  /** View-only settings access: every field is disabled and there is no Save button. */
  readOnly?: boolean;
  /** Only the OWNER may change the business type; moderators with settings access see it read-only. */
  canChangeBusinessType?: boolean;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  // ?tab=support opens that tab (links from notifications).
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<TabKey>(() => {
    const t = searchParams.get("tab");
    return t && (TAB_KEYS as readonly string[]).includes(t) ? (t as TabKey) : "profile";
  });

  const initialPolicy = workspace.paymentPolicy ?? "";
  const [codEnabled, setCodEnabled] = useState(() => !initialPolicy || /cash|cod|ক্যাশ/i.test(initialPolicy));
  const [bkashAdvance, setBkashAdvance] = useState(() => /bkash|nagad|advance|বিকাশ|অগ্রিম/i.test(initialPolicy));
  const [pendingBizType, setPendingBizType] = useState<SettingsInput["businessType"] | null>(null);

  const form = useForm<SettingsInput>({
    resolver: zodResolver(getSettingsSchema(lang)),
    mode: "onChange",
    defaultValues: {
      name: workspace.name ?? "",
      logoUrl: workspace.logoUrl ?? "",
      businessType: workspace.businessType ?? "PRODUCT_STORE",
      customerTone: workspace.customerTone ?? "FRIENDLY",
      language: workspace.language ?? "BANGLA",
      businessDescription: workspace.businessDescription ?? "",
      deliveryChargeInsideDhaka: workspace.deliveryChargeInsideDhaka ?? 60,
      deliveryChargeOutsideDhaka: workspace.deliveryChargeOutsideDhaka ?? 120,
      deliveryTimeInsideDhaka: workspace.deliveryTimeInsideDhaka ?? "1-2 days",
      deliveryTimeOutsideDhaka: workspace.deliveryTimeOutsideDhaka ?? "2-3 days",
      deliveryOfferTitle: workspace.deliveryOfferTitle ?? "",
      deliveryDiscountType: workspace.deliveryDiscountType ?? "AMOUNT",
      deliveryDiscount: workspace.deliveryDiscount ?? 0,
      deliveryDiscountEndsAt: offerEndToDateInput(workspace.deliveryDiscountEndsAt),
      serviceMode: workspace.serviceMode ?? "",
      serviceArea: workspace.serviceArea ?? "",
      serviceHours: workspace.serviceHours ?? "",
      serviceOffDays: workspace.serviceOffDays ?? [],
      paymentPolicy: workspace.paymentPolicy ?? "",
      returnPolicy: workspace.returnPolicy ?? "",
      supportPhone: workspace.supportPhone ?? "",
      fallbackMessage: workspace.fallbackMessage ?? "",
      aiInstructions: workspace.aiInstructions ?? "",
      aiEnabled: workspace.aiEnabled ?? true,
      commentPublicReply: workspace.commentPublicReply ?? true,
      commentInboxMessage: workspace.commentInboxMessage ?? true,
      commentReplyTemplate: workspace.commentReplyTemplate ?? "",
      commentReplyCasual: workspace.commentReplyCasual ?? true,
      commentInfoInReply: workspace.commentInfoInReply ?? false,
      commentLike: workspace.commentLike ?? false,
      commentAutoHide: workspace.commentAutoHide ?? false,
      aiReadImages: workspace.aiReadImages ?? true,
      aiReadVoice: workspace.aiReadVoice ?? true,
      aiCanEditOrders: workspace.aiCanEditOrders ?? true,
      aiCanEditBookings: workspace.aiCanEditBookings ?? true,
      orderChangeHandoffMessage: workspace.orderChangeHandoffMessage ?? "",
      productCardButton: workspace.productCardButton ?? true,
      productCardButtonText: workspace.productCardButtonText ?? "",
      serviceCardButton: workspace.serviceCardButton ?? true,
      serviceCardButtonText: workspace.serviceCardButtonText ?? "",
      aiHoursEnabled: workspace.aiHoursEnabled ?? false,
      aiHoursStart: minutesToTime(workspace.aiHoursStart ?? 540),
      aiHoursEnd: minutesToTime(workspace.aiHoursEnd ?? 1320),
      offHoursMessage: workspace.offHoursMessage ?? "",
      dailyCreditLimit: workspace.dailyCreditLimit ?? 0,
      lowCreditThreshold: workspace.lowCreditThreshold ?? 30,
      ...quietHoursFormValues(quietHours),
      mutedNotifications: (workspace.mutedNotifications ?? []).filter((t): t is SettingsInput["mutedNotifications"][number] =>
        (NOTIFICATION_TYPES as readonly string[]).includes(t),
      ),
    },
  });

  const bizType = workspace.businessType;
  const watchedBizType = form.watch("businessType");
  const isCreator = bizType === "CONTENT_CREATOR";
  const hasProducts = bizType === "PRODUCT_STORE" || bizType === "BOTH";
  const hasServices = bizType === "SERVICE_BUSINESS" || bizType === "BOTH";
  const effectiveTab = isCreator && tab === "delivery" ? "profile" : tab;

  function syncPaymentCheckboxes(nextCod: boolean, nextBkash: boolean) {
    setCodEnabled(nextCod);
    setBkashAdvance(nextBkash);
    const parts: string[] = [];
    if (nextCod) parts.push(bn ? "সারা বাংলাদেশে ক্যাশ অন ডেলিভারি সুবিধা রয়েছে।" : "Cash on Delivery available.");
    if (nextBkash) parts.push(bn ? "ঢাকার বাইরে অর্ডারে ১০০ টাকা বিকাশ/নগদ অগ্রিম প্রযোজ্য।" : "Outside Dhaka requires 100 BDT bKash/Nagad advance.");
    form.setValue("paymentPolicy", parts.join(" "), { shouldDirty: true, shouldValidate: true });
  }

  const onSubmit = form.handleSubmit(
    async (values) => {
      const result = await withTopLoader(() => updateSettingsAction(values));
      if (handleActionResult(result, form)) {
        form.reset(values);
        router.refresh();
      } else if (!result.ok && result.fieldErrors) {
        const firstKey = Object.keys(result.fieldErrors)[0];
        if (firstKey && FIELD_TAB[firstKey]) setTab(FIELD_TAB[firstKey]);
      }
    },
    (errors) => {
      const firstKey = Object.keys(errors)[0];
      if (firstKey && FIELD_TAB[firstKey]) setTab(FIELD_TAB[firstKey]);
      handleInvalidForm(errors);
    },
  );

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Tabs value={effectiveTab} onValueChange={(v) => setTab(v as TabKey)} className="space-y-4">
          <TabsList className={`grid h-auto w-full grid-cols-2 gap-1 ${isCreator ? "sm:grid-cols-4" : "sm:grid-cols-5"}`}>
            <TabsTrigger value="profile" className="gap-1.5 py-2">
              <Store className="h-3.5 w-3.5" />
              {isCreator ? (bn ? "ক্রিয়েটর প্রোফাইল" : "Creator Profile") : bn ? "বিজনেস প্রোফাইল" : "Business Profile"}
            </TabsTrigger>
            {!isCreator && (
              <TabsTrigger value="delivery" className="gap-1.5 py-2">
                {hasServices && !hasProducts ? (
                  <Briefcase className="h-3.5 w-3.5" />
                ) : (
                  <Truck className="h-3.5 w-3.5" />
                )}
                {hasServices && !hasProducts
                  ? bn
                    ? "সার্ভিস ও পেমেন্ট"
                    : "Service & Payment"
                  : hasServices && hasProducts
                    ? bn
                      ? "ডেলিভারি, সার্ভিস ও পেমেন্ট"
                      : "Delivery, Service & Payment"
                    : bn
                      ? "ডেলিভারি ও পেমেন্ট"
                      : "Delivery & Payment"}
              </TabsTrigger>
            )}
            <TabsTrigger value="support" className="gap-1.5 py-2">
              <Bot className="h-3.5 w-3.5" />
              {bn ? "সাপোর্ট ও AI" : "Support & AI"}
            </TabsTrigger>
            <TabsTrigger value="comments" className="gap-1.5 py-2">
              <MessageSquareText className="h-3.5 w-3.5" />
              {bn ? "কমেন্ট রিপ্লাই" : "Comments"}
            </TabsTrigger>
            <TabsTrigger value="notifications" className="gap-1.5 py-2">
              <Bell className="h-3.5 w-3.5" />
              {bn ? "নোটিফিকেশন" : "Notifications"}
            </TabsTrigger>
          </TabsList>
          {/* A disabled fieldset disables every input, switch and button inside it (tabs stay usable). */}
          <fieldset disabled={readOnly} className="m-0 min-w-0 space-y-4 border-0 p-0">

          {/* Tab 1: Business Profile */}
          <TabsContent value="profile" forceMount className="mt-0 data-[state=inactive]:hidden">
            <Card>
              <CardHeader>
                <CardTitle>
                  {isCreator ? (bn ? "ক্রিয়েটর প্রোফাইল" : "Creator profile") : bn ? "বিজনেস প্রোফাইল" : "Business profile"}
                </CardTitle>
                <CardDescription>
                  {isCreator
                    ? bn
                      ? "জটিল প্রম্পট লেখার দরকার নেই—আপনার পেজ সম্পর্কে সহজ তথ্য দিন, AI নিজেই ফলোয়ারদের সাথে কথা বলবে।"
                      : "Simple details about your page — no prompt writing needed. The AI replies to your followers automatically."
                    : bn
                      ? "জটিল প্রম্পট লেখার দরকার নেই—নিচের সহজ তথ্যগুলো দিন, AI নিজেই কাস্টমারদের সাথে কথা বলবে।"
                      : "Simple details about your shop — no prompt writing needed. The AI builds its instructions automatically."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="logoUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {isCreator ? (bn ? "পেজ / প্রোফাইল ছবি" : "Page / profile photo") : bn ? "বিজনেস লোগো" : "Organization logo"}
                      </FormLabel>
                      <FormControl>
                        <ImageUploader
                          kind="workspace"
                          lockSquare
                          lang={lang}
                          value={field.value ?? ""}
                          onChange={field.onChange}
                          savedUrl={workspace.logoUrl}
                          nameHint={form.watch("name")}
                          label={
                            isCreator
                              ? bn ? "পেজের ছবি আপলোড ও ক্রপ করুন" : "Upload & crop page photo"
                              : bn ? "বিজনেস লোগো আপলোড ও ক্রপ করুন" : "Upload & crop business logo"
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          {isCreator ? (bn ? "পেজ / ক্রিয়েটর নাম" : "Page / creator name") : bn ? "বিজনেসের নাম" : "Business name"}
                        </FormLabel>
                        <FormControl>
                          <Input
                            placeholder={
                              isCreator
                                ? bn ? "যেমন: রাফি'স টেক ল্যাব" : "e.g. Rafi's Tech Lab"
                                : bn ? "যেমন: রাকিব'স গ্যাজেট হাব" : "e.g. Rakib's Gadget Hub"
                            }
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="businessType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "প্রোফাইলের ধরন" : "Profile type"}</FormLabel>
                        <Select
                          value={field.value}
                          disabled={!canChangeBusinessType}
                          onValueChange={(nextVal) => {
                            if (nextVal !== field.value) {
                              setPendingBizType(nextVal as SettingsInput["businessType"]);
                            }
                          }}
                        >
                          <FormControl data-field="businessType">
                            <SelectTrigger>
                              <SelectValue placeholder={bn ? "প্রোফাইলের ধরন বাছাই করুন" : "Choose profile type"} />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="PRODUCT_STORE">{bn ? "পণ্য বিক্রি" : "Product Store"}</SelectItem>
                            <SelectItem value="SERVICE_BUSINESS">{bn ? "সার্ভিস ব্যবসা" : "Service Business"}</SelectItem>
                            <SelectItem value="BOTH">{bn ? "পণ্য ও সার্ভিস উভয়ই" : "Both Products & Services"}</SelectItem>
                            <SelectItem value="CONTENT_CREATOR">{bn ? "কনটেন্ট ক্রিয়েটর" : "Content Creator"}</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormDescription>
                          {watchedBizType !== workspace.businessType ? (
                            <span className="font-medium text-amber-300">
                              {bn
                                ? 'পরিবর্তনটি কার্যকর করতে নিচের "সেভ করুন" বাটনে ক্লিক করুন।'
                                : 'Click "Save settings" below to apply this change.'}
                            </span>
                          ) : bn ? (
                            "ধরন বদলালেও আপনার আগের কোনো পণ্য, সার্ভিস বা পোস্ট রিসোর্স মুছে যাবে না।"
                          ) : (
                            "Switching profile type never deletes your existing products, services, or post resources."
                          )}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="customerTone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          {isCreator ? (bn ? "ফলোয়ার সম্বোধন" : "Follower greeting tone") : bn ? "কাস্টমার সম্বোধন" : "Customer greeting tone"}
                        </FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl data-field="customerTone">
                            <SelectTrigger>
                              <SelectValue placeholder={bn ? "সম্বোধন বাছাই করুন" : "Choose greeting tone"} />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="FRIENDLY">{bn ? "ভাইয়া / আপু (বন্ধুত্বপূর্ণ)" : "Friendly (Bhaiya / Apu)"}</SelectItem>
                            <SelectItem value="FORMAL">{bn ? "স্যার / ম্যাম (অফিশিয়াল)" : "Formal (Sir / Ma'am)"}</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="language"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "AI রিপ্লাইয়ের ভাষা" : "AI reply language"}</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl data-field="language">
                            <SelectTrigger>
                              <SelectValue placeholder={bn ? "ভাষা বাছাই করুন" : "Choose a language"} />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="AUTO">{bn ? "অটো" : "Auto"}</SelectItem>
                            <SelectItem value="BANGLA">{bn ? "বাংলা" : "Bangla"}</SelectItem>
                            <SelectItem value="ENGLISH">{bn ? "ইংরেজি" : "English"}</SelectItem>
                            <SelectItem value="BANGLISH">{bn ? "বাংলিশ" : "Banglish"}</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormDescription>
                          {bn
                            ? "AI সবসময় এই ভাষায় উত্তর দেবে, কাস্টমার যে ভাষাতেই লিখুক। অটো দিলে কাস্টমার যে ভাষায় লেখে, সেই ভাষায় উত্তর দেবে।"
                            : "The AI always replies in this language, whatever the customer writes in. Auto replies in the customer's own language."}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="businessDescription"
                  render={({ field }) => {
                    const len = (field.value ?? "").length;
                    const isOver = len > SETTINGS_TEXT_MAX;
                    const isNear = !isOver && len >= SETTINGS_TEXT_MAX * 0.9;
                    return (
                      <FormItem>
                        <FormLabel>
                          {isCreator ? (bn ? "আপনার পেজ সম্পর্কে" : "About your page") : bn ? "বিজনেস সম্পর্কে" : "About the business"}
                        </FormLabel>
                        <FormControl>
                          <Textarea
                            rows={3}
                            showCount={false}
                            placeholder={
                              isCreator
                                ? bn
                                  ? "যেমন: আমি টেক, এআই ও কনটেন্ট ক্রিয়েশন নিয়ে ভিডিও ও টিউটোরিয়াল বানাই।"
                                  : "e.g. I create videos, tutorials, and free guides about tech and AI."
                                : bn
                                  ? "যেমন: আমরা ১০০% অরিজিনাল মোবাইল এক্সেসরিজ ও গ্যাজেট বিক্রি করি। মিরপুর-১০, ঢাকা।"
                                  : "e.g. 100% original mobile accessories with home delivery all over Bangladesh. Shop in Mirpur-10, Dhaka."
                            }
                            {...field}
                          />
                        </FormControl>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <FormMessage />
                          </div>
                          <span
                            className={`shrink-0 text-[11px] tabular-nums ${
                              isOver ? "font-medium text-rose-400" : isNear ? "text-amber-300" : "text-muted-foreground"
                            }`}
                          >
                            {len} / {SETTINGS_TEXT_MAX}
                          </span>
                        </div>
                      </FormItem>
                    );
                  }}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 2: Delivery, Service & Payment */}
          {!isCreator && (
          <TabsContent value="delivery" forceMount className="mt-0 data-[state=inactive]:hidden">
            <Card>
              <CardHeader>
                <CardTitle>
                  {hasServices && !hasProducts
                    ? bn
                      ? "সার্ভিস ও পেমেন্ট নিয়ম"
                      : "Service & payment settings"
                    : hasServices && hasProducts
                      ? bn
                        ? "ডেলিভারি, সার্ভিস ও পেমেন্ট নিয়ম"
                        : "Delivery, service & payment"
                      : bn
                        ? "ডেলিভারি চার্জ ও পেমেন্ট নিয়ম"
                        : "Delivery charges, timeline & payment"}
                </CardTitle>
                <CardDescription>
                  {hasServices && !hasProducts
                    ? bn
                      ? "সার্ভিসের ধরন, এলাকা, সময়সূচি ও পেমেন্টের নিয়ম লিখুন — AI বুকিংয়ের সময় এগুলো ব্যবহার করবে।"
                      : "Used by the AI to explain service mode, area, hours, and booking payment policy."
                    : bn
                      ? "AI এই হিসাব অনুযায়ী কাস্টমারকে ডেলিভারি চার্জ, সার্ভিস তথ্য ও মোট দাম বলবে।"
                      : "Used by the AI to quote delivery times, service details, and order totals automatically."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {hasServices && (
                  <div className="space-y-4 rounded-xl border border-sky-500/20 bg-sky-500/[0.04] p-4">
                    <p className="text-xs font-semibold text-sky-300">
                      {bn ? "সার্ভিস সেটিংস" : "Service settings"}
                    </p>
                    <div className="grid gap-4 sm:grid-cols-3">
                      <FormField
                        control={form.control}
                        name="serviceMode"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>{bn ? "সার্ভিসের ধরন" : "Service mode"}</FormLabel>
                            <Select value={field.value || "__NONE__"} onValueChange={(v) => field.onChange(v === "__NONE__" ? "" : v)}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder={bn ? "বেছে নিন" : "Select mode"} />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="__NONE__">{bn ? "যেকোনো" : "Flexible"}</SelectItem>
                                <SelectItem value="ONLINE">{bn ? "অনলাইন" : "Online"}</SelectItem>
                                <SelectItem value="HOME_VISIT">{bn ? "হোম সার্ভিস" : "Home Visit"}</SelectItem>
                                <SelectItem value="CENTER_VISIT">{bn ? "অফিস" : "In-Office"}</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="serviceArea"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>{bn ? "সার্ভিস এলাকা" : "Service area"}</FormLabel>
                            <FormControl>
                              <Input placeholder={bn ? "যেমন: ঢাকা সিটি / বাংলাদেশ" : "e.g. Dhaka City / Bangladesh"} {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="serviceHours"
                        render={({ field }) => {
                          const parts = (field.value ?? "").split(" - ").map((s) => s.trim());
                          const startVal = parts[0] || "";
                          const endVal = parts[1] || "";

                          return (
                            <FormItem>
                              <FormLabel>{bn ? "সার্ভিস সময়সূচি" : "Service hours"}</FormLabel>
                              <div className="flex items-center gap-1.5">
                                <TimePicker12h
                                  value={startVal}
                                  placeholder={bn ? "শুরু" : "From"}
                                  onChange={(nextStart) => {
                                    field.onChange(`${nextStart} - ${endVal || "8:00 PM"}`);
                                  }}
                                />
                                <span className="text-xs text-slate-400">–</span>
                                <TimePicker12h
                                  value={endVal}
                                  placeholder={bn ? "শেষ" : "To"}
                                  onChange={(nextEnd) => {
                                    field.onChange(`${startVal || "10:00 AM"} - ${nextEnd}`);
                                  }}
                                />
                              </div>
                              <FormMessage />
                            </FormItem>
                          );
                        }}
                      />
                    </div>

                    <FormField
                      control={form.control}
                      name="serviceOffDays"
                      render={({ field }) => {
                        const DAYS = [
                          { value: "Saturday", bn: "শনিবার", en: "Sat" },
                          { value: "Sunday", bn: "রবিবার", en: "Sun" },
                          { value: "Monday", bn: "সোমবার", en: "Mon" },
                          { value: "Tuesday", bn: "মঙ্গলবার", en: "Tue" },
                          { value: "Wednesday", bn: "বুধবার", en: "Wed" },
                          { value: "Thursday", bn: "বৃহস্পতিবার", en: "Thu" },
                          { value: "Friday", bn: "শুক্রবার", en: "Fri" },
                        ] as const;
                        const selected = field.value ?? [];
                        const toggleDay = (day: string) => {
                          if (selected.includes(day)) {
                            field.onChange(selected.filter((d) => d !== day));
                          } else {
                            field.onChange([...selected, day]);
                          }
                        };
                        return (
                          <FormItem>
                            <FormLabel>{bn ? "সাপ্তাহিক বন্ধের দিন" : "Weekly Off Days"}</FormLabel>
                            <div className="flex flex-wrap gap-2 pt-0.5">
                              {DAYS.map((d) => {
                                const active = selected.includes(d.value);
                                return (
                                  <button
                                    key={d.value}
                                    type="button"
                                    onClick={() => toggleDay(d.value)}
                                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                                      active
                                        ? "border-rose-400/60 bg-rose-500/20 text-rose-200"
                                        : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08] hover:text-white"
                                    }`}
                                  >
                                    {bn ? d.bn : d.en}
                                  </button>
                                );
                              })}
                            </div>
                            <FormMessage />
                          </FormItem>
                        );
                      }}
                    />
                  </div>
                )}

                <div className={hasProducts ? "grid gap-4 sm:grid-cols-2" : "hidden"}>
                  <FormField
                    control={form.control}
                    name="deliveryChargeInsideDhaka"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "ঢাকার ভেতরে ডেলিভারি (৳)" : "Delivery inside Dhaka (৳)"}</FormLabel>
                        <FormControl>
                          <NumberInput placeholder="e.g. 60" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="deliveryTimeInsideDhaka"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "ঢাকার ভেতরে সময়" : "Inside Dhaka timeline"}</FormLabel>
                        <FormControl>
                          <Input placeholder={bn ? "যেমন: ১-২ দিন" : "e.g. 1-2 days"} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="deliveryChargeOutsideDhaka"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "ঢাকার বাইরে ডেলিভারি (৳)" : "Delivery outside Dhaka (৳)"}</FormLabel>
                        <FormControl>
                          <NumberInput placeholder="e.g. 120" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="deliveryTimeOutsideDhaka"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "ঢাকার বাইরে সময়" : "Outside Dhaka timeline"}</FormLabel>
                        <FormControl>
                          <Input placeholder={bn ? "যেমন: ২-৩ দিন" : "e.g. 2-3 days"} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {hasProducts && <DeliveryOfferFields form={form} bn={bn} />}

                <div className={hasProducts ? "rounded-xl border border-white/10 bg-white/[0.02] p-3.5" : "hidden"}>
                  <p className="mb-3 text-xs font-medium text-slate-300">
                    {bn ? "সহজ পেমেন্ট অপশন (ট্যাপ করে সিলেক্ট করুন):" : "Quick payment options:"}
                  </p>
                  <div className="flex flex-wrap gap-6 text-sm">
                    <label className="flex cursor-pointer items-center gap-2.5">
                      <Switch
                        checked={codEnabled}
                        onCheckedChange={(checked) => syncPaymentCheckboxes(checked, bkashAdvance)}
                      />
                      <span>{bn ? "ক্যাশ অন ডেলিভারি (COD)" : "Cash on Delivery (COD)"}</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2.5">
                      <Switch
                        checked={bkashAdvance}
                        onCheckedChange={(checked) => syncPaymentCheckboxes(codEnabled, checked)}
                      />
                      <span>{bn ? "বিকাশ / নগদ অগ্রিম" : "bKash / Nagad advance"}</span>
                    </label>
                  </div>
                </div>

                <FormField
                  control={form.control}
                  name="paymentPolicy"
                  render={({ field }) => {
                    const len = (field.value ?? "").length;
                    const isOver = len > SETTINGS_TEXT_MAX;
                    const isNear = !isOver && len >= SETTINGS_TEXT_MAX * 0.9;
                    return (
                      <FormItem>
                        <FormLabel>{bn ? "পেমেন্ট ও অগ্রিম নিয়ম" : "Payment & advance policy"}</FormLabel>
                        <FormControl>
                          <MarkdownTextarea
                            rows={2}
                            placeholder={
                              bn
                                ? "যেমন: সারা বাংলাদেশে ক্যাশ অন ডেলিভারি। ঢাকার বাইরে ১০০ টাকা বিকাশ অগ্রিম।"
                                : "Cash on Delivery available. Outside Dhaka requires 100 BDT bKash advance."
                            }
                            {...field}
                          />
                        </FormControl>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <FormMessage />
                          </div>
                          <span
                            className={`shrink-0 text-[11px] tabular-nums ${
                              isOver ? "font-medium text-rose-400" : isNear ? "text-amber-300" : "text-muted-foreground"
                            }`}
                          >
                            {len} / {SETTINGS_TEXT_MAX}
                          </span>
                        </div>
                      </FormItem>
                    );
                  }}
                />
                <FormField
                  control={form.control}
                  name="returnPolicy"
                  render={({ field }) => {
                    const len = (field.value ?? "").length;
                    const isOver = len > SETTINGS_TEXT_MAX;
                    const isNear = !isOver && len >= SETTINGS_TEXT_MAX * 0.9;
                    return (
                      <FormItem>
                        <FormLabel>{bn ? "রিটার্ন ও এক্সচেঞ্জ নিয়ম" : "Return / exchange policy"}</FormLabel>
                        <FormControl>
                          <MarkdownTextarea
                            rows={2}
                            placeholder={
                              bn
                                ? "যেমন: ৭ দিনের মধ্যে কোনো সমস্যা থাকলে রিপ্লেসমেন্ট। পণ্য অবশ্যই অব্যবহৃত হতে হবে।"
                                : "e.g. 7-day replacement for manufacturing defects. Product must be unused and in original box."
                            }
                            {...field}
                          />
                        </FormControl>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <FormMessage />
                          </div>
                          <span
                            className={`shrink-0 text-[11px] tabular-nums ${
                              isOver ? "font-medium text-rose-400" : isNear ? "text-amber-300" : "text-muted-foreground"
                            }`}
                          >
                            {len} / {SETTINGS_TEXT_MAX}
                          </span>
                        </div>
                      </FormItem>
                    );
                  }}
                />
              </CardContent>
            </Card>
          </TabsContent>
          )}

          {/* Tab 3: Support & AI */}
          <TabsContent value="support" forceMount className="mt-0 data-[state=inactive]:hidden">
            <Card>
              <CardHeader>
                <CardTitle>{bn ? "জরুরি সাপোর্ট ও AI কন্ট্রোল" : "Support & AI control"}</CardTitle>
                <CardDescription>
                  {bn
                    ? "কাস্টমার মানুষের সাথে কথা বলতে চাইলে এই সাপোর্ট নম্বর দেওয়া হবে।"
                    : "Where customers can reach you in emergencies, plus AI auto-reply toggle."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="supportPhone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "জরুরি সাপোর্ট নম্বর" : "Emergency support phone"}</FormLabel>
                        <FormControl>
                          <Input placeholder="017XXXXXXXX" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="fallbackMessage"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "ফলব্যাক মেসেজ" : "Fallback message"}</FormLabel>
                        <FormControl>
                          <Input
                            placeholder={
                              bn
                                ? "যেমন: একজন প্রতিনিধি শীঘ্রই আপনার সাথে যোগাযোগ করবেন।"
                                : "e.g. A team member will reach out to you shortly."
                            }
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <Separator />
                <FormField
                  control={form.control}
                  name="aiEnabled"
                  render={({ field }) => (
                    <SwitchRow icon={<Bot />} checked={field.value} onCheckedChange={field.onChange} title={bn ? "AI অটো-রিপ্লাই চালু রাখুন" : "AI auto-reply"} description={bn
                            ? "বন্ধ করলে সব মেসেজের উত্তর আপনাকে ইনবক্স থেকে ম্যানুয়ালি দিতে হবে।"
                            : "Turn off to answer every channel manually from the inbox."} />
                  )}
                />
                <FormField
                  control={form.control}
                  name="aiReadImages"
                  render={({ field }) => (
                    <SwitchRow icon={<ImageIcon />} checked={field.value} onCheckedChange={field.onChange} title={bn ? "কাস্টমারের ছবি দেখে উত্তর" : "Read customer photos"} description={bn
                            ? `চালু থাকলে ছবিসহ প্রতিটি উত্তরে ${localDigits(CREDIT_COSTS.IMAGE, "bn")} ক্রেডিট কাটে। বন্ধ রাখলে শুধু ছবি পাঠালে AI উত্তর দেবে না, আপনাকে নোটিফিকেশন দেবে (খরচ বাঁচবে)।`
                            : `Each reply that reads a photo costs ${CREDIT_COSTS.IMAGE} credits. Off: photo-only messages wait for your team and you get notified (saves credits).`} />
                  )}
                />
                <FormField
                  control={form.control}
                  name="aiReadVoice"
                  render={({ field }) => (
                    <SwitchRow icon={<Mic />} checked={field.value} onCheckedChange={field.onChange} title={bn ? "ভয়েস মেসেজ শুনে উত্তর" : "Listen to voice messages"} description={bn
                            ? `চালু থাকলে ভয়েসসহ প্রতিটি উত্তরে ${localDigits(CREDIT_COSTS.VOICE, "bn")} ক্রেডিট কাটে। বন্ধ রাখলে ভয়েস মেসেজের উত্তর আপনাকে দিতে হবে, আপনাকে নোটিফিকেশন দেবে (খরচ বাঁচবে)।`
                            : `Each reply that transcribes a voice note costs ${CREDIT_COSTS.VOICE} credits. Off: voice messages wait for your team and you get notified (saves credits).`} />
                  )}
                />

                <Separator />
                <BusinessHoursFields form={form} bn={bn} />
                <CreditControlFields form={form} bn={bn} />

                {(hasProducts || hasServices) && (
                  <>
                    <Separator />
                    {hasProducts && (
                      <CardButtonFields
                        form={form}
                        bn={bn}
                        switchName="productCardButton"
                        textName="productCardButtonText"
                        title={bn ? "পণ্যের কার্ডে “এটি নিতে চাই” বাটন" : "“এটি নিতে চাই” button on product cards"}
                        fallback={DEFAULT_PRODUCT_CARD_BUTTON}
                      />
                    )}
                    {hasServices && (
                      <CardButtonFields
                        form={form}
                        bn={bn}
                        switchName="serviceCardButton"
                        textName="serviceCardButtonText"
                        title={bn ? "সার্ভিসের কার্ডে “বুক করতে চাই” বাটন" : "“বুক করতে চাই” button on service cards"}
                        fallback={DEFAULT_SERVICE_CARD_BUTTON}
                      />
                    )}
                  </>
                )}

                {(hasProducts || hasServices) && (
                  <>
                    <Separator />
                    {hasProducts && (
                      <FormField
                        control={form.control}
                        name="aiCanEditOrders"
                        render={({ field }) => (
                          <SwitchRow icon={<PackageCheck />} checked={field.value} onCheckedChange={field.onChange} title={bn ? "AI অর্ডার পরিবর্তন করতে পারবে" : "AI can change orders"} description={bn
                                  ? "চালু থাকলে কাস্টমারের অনুরোধে AI পেন্ডিং অর্ডার বদলাবে, বন্ধ থাকলে আপনাকে জানাবে। কনফার্ম অর্ডার কখনো বদলায় না।"
                                  : "On: the AI edits pending orders on request. Off: it tells your team. Confirmed orders never change."} />
                        )}
                      />
                    )}
                    {hasServices && (
                      <FormField
                        control={form.control}
                        name="aiCanEditBookings"
                        render={({ field }) => (
                          <SwitchRow icon={<CalendarCheck />} checked={field.value} onCheckedChange={field.onChange} title={bn ? "AI বুকিং পরিবর্তন করতে পারবে" : "AI can change bookings"} description={bn
                                  ? "চালু থাকলে কাস্টমারের অনুরোধে AI পেন্ডিং বুকিং বদলাবে, বন্ধ থাকলে আপনাকে জানাবে। কনফার্ম বুকিং কখনো বদলায় না।"
                                  : "On: the AI edits pending bookings on request. Off: it tells your team. Confirmed bookings never change."} />
                        )}
                      />
                    )}
                    <FormField
                      control={form.control}
                      name="orderChangeHandoffMessage"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>
                            {hasProducts
                              ? bn ? "অর্ডার/বুকিং পরিবর্তনের অনুরোধে AI যা বলবে" : "What the AI says when it passes a change to your team"
                              : bn ? "বুকিং পরিবর্তনের অনুরোধে AI যা বলবে" : "What the AI says when it passes a booking change to your team"}
                          </FormLabel>
                          <FormDescription>
                            {bn
                              ? "কনফার্ম হওয়া অর্ডার/বুকিং বদলাতে চাইলে (বা উপরের অপশন বন্ধ থাকলে) AI এই কথাটা বলে আপনাকে হ্যান্ডওভার করবে। খালি রাখলে ঘরের ভেতরের নমুনা লেখাটা ব্যবহার হবে।"
                              : "Said when a customer wants to change a confirmed order/booking (or AI changes are off), then the chat is handed to your team. Leave empty to use the sample text in the box."}
                          </FormDescription>
                          <FormControl>
                            <Textarea
                              rows={2}
                              maxCount={SHORT_TEXT_MAX}
                              placeholder={
                                bn
                                  ? "আপনার অনুরোধটি অ্যাডমিনকে জানানো হয়েছে। অ্যাডমিন শীঘ্রই আপনাকে বিস্তারিত জানাবেন।"
                                  : "Your request has been passed to our admin. They will contact you with the details shortly."
                              }
                              {...field}
                              value={field.value ?? ""}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </>
                )}

                <FormField
                  control={form.control}
                  name="aiInstructions"
                  render={({ field }) => {
                    const len = (field.value ?? "").length;
                    return (
                      <FormItem>
                        <FormLabel>{bn ? "অতিরিক্ত নির্দেশনা" : "Extra instructions"}</FormLabel>
                        <FormControl>
                          <Textarea
                            rows={3}
                            showCount={false}
                            placeholder={
                              bn
                                ? "যেমন: প্রথম মেসেজে 'আসসালামু আলাইকুম' বলবে। ডিসকাউন্ট চাইলে টিমের সাথে কথা বলতে বলবে।"
                                : "e.g. Always greet with 'Assalamu Alaikum'. Never promise discounts — ask the team."
                            }
                            {...field}
                          />
                        </FormControl>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <FormMessage />
                          </div>
                          <span
                            className={`shrink-0 text-[11px] tabular-nums ${
                              len > SETTINGS_TEXT_MAX ? "font-medium text-rose-400" : len >= SETTINGS_TEXT_MAX * 0.9 ? "text-amber-300" : "text-muted-foreground"
                            }`}
                          >
                            {len} / {SETTINGS_TEXT_MAX}
                          </span>
                        </div>
                      </FormItem>
                    );
                  }}
                />
              </CardContent>
            </Card>

          </TabsContent>

          {/* Tab 4: Comments */}
          <TabsContent value="comments" forceMount className="mt-0 data-[state=inactive]:hidden">
            <Card>
              <CardHeader>
                <CardTitle>{bn ? "Facebook ও Instagram কমেন্ট" : "Facebook & Instagram comments"}</CardTitle>
                <CardDescription>
                  {bn
                    ? `পোস্টে কেউ কমেন্ট করলে AI নাম ধরে কমেন্টে রিপ্লাই দেবে এবং ইনবক্সে বিস্তারিত পাঠাবে (প্রতি কমেন্টে ${localDigits(CREDIT_COSTS.TEXT, "bn")} ক্রেডিট)।`
                    : `When someone comments on your post, the AI replies under the comment by name and sends full details to their inbox (${CREDIT_COSTS.TEXT} credits per comment).`}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="commentPublicReply"
                  render={({ field }) => (
                    <SwitchRow icon={<Reply />} checked={field.value} onCheckedChange={field.onChange} title={bn ? "কমেন্টের নিচে পাবলিক রিপ্লাই" : "Reply under the comment"} description={bn
                            ? "কমেন্টকারীর নাম ধরে ছোট একটি রিপ্লাই (@username on Instagram)।"
                            : "A short public reply addressing the commenter by name (@username on Instagram)."} />
                  )}
                />
                {!isCreator && form.watch("commentPublicReply") && (
                  <FormField
                    control={form.control}
                    name="commentInfoInReply"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "দাম বা প্রোডাক্টের তথ্য চাইলে কোথায় দেবে" : "Where to give price or product info"}</FormLabel>
                        <FormDescription>
                          {bn
                            ? "কেউ কমেন্টে দাম বা বিস্তারিত জানতে চাইলে AI কোথায় উত্তর দেবে।"
                            : "When someone asks for the price or details in a comment, where the AI answers."}
                        </FormDescription>
                        <Select value={field.value ? "COMMENT" : "INBOX"} onValueChange={(v) => field.onChange(v === "COMMENT")}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="INBOX">{bn ? "ইনবক্সে" : "In the inbox"}</SelectItem>
                            <SelectItem value="COMMENT">{bn ? "কমেন্টের রিপ্লাইতে" : "In the comment reply"}</SelectItem>
                          </SelectContent>
                        </Select>
                        <p className="text-[11px] text-muted-foreground">
                          {field.value
                            ? bn
                              ? "AI কমেন্টের রিপ্লাইতেই দাম ও তথ্য লিখে দেবে। এই অবস্থায় নিচের নির্দিষ্ট পাবলিক রিপ্লাই ব্যবহার হবে না।"
                              : "The AI writes the price and info in the comment reply itself. The fixed public reply below is not used then."
                            : bn
                              ? "AI কমেন্টে শুধু ইনবক্স চেক করতে বলবে, দাম ও তথ্য ইনবক্সে পাঠাবে।"
                              : "The AI asks them to check their inbox and sends the price and info there."}
                        </p>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
                <FormField
                  control={form.control}
                  name="commentReplyTemplate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "নির্দিষ্ট পাবলিক রিপ্লাই" : "Fixed public reply"}</FormLabel>
                      <FormDescription>
                        {bn ? (
                          <>
                            <code>{"{name}"}</code> দিলে কমেন্টকারীর নাম বসবে। খালি রাখলে AI নিজেই রিপ্লাই লিখবে।
                          </>
                        ) : (
                          <>
                            <code>{"{name}"}</code> becomes the commenter&apos;s first name. Leave empty to let the AI write each reply.
                          </>
                        )}
                      </FormDescription>
                      <FormControl>
                        <Textarea
                          rows={2}
                          maxCount={SHORT_TEXT_MAX}
                          placeholder={
                            bn
                              ? "যেমন: {name}, আপনার ইনবক্সে বিস্তারিত পাঠিয়ে দিয়েছি ✅ অনুগ্রহ করে চেক করুন।"
                              : "e.g. {name}, we have sent the details to your inbox ✅ please check."
                          }
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Separator />
                <FormField
                  control={form.control}
                  name="commentInboxMessage"
                  render={({ field }) => (
                    <SwitchRow icon={<Send />} checked={field.value} onCheckedChange={field.onChange} title={bn ? "ইনবক্সে বিস্তারিত পাঠান" : "Send details to their inbox"} description={isCreator
                            ? bn
                              ? "কমেন্টকারীর ইনবক্সে প্রাইভেট মেসেজ ও রিসোর্স পাঠাবে।"
                              : "Sends a private Messenger / Instagram message and resource to the commenter's inbox."
                            : hasServices && !hasProducts
                              ? bn
                                ? "সার্ভিস ফি, প্যাকেজ ও সময়কালসহ প্রাইভেট মেসেজ পাঠাবে। এরপর ইনবক্স থেকেই বুকিং নেবে।"
                                : "A private Messenger / Instagram message with fee, packages and duration info. The chat then takes bookings in your Inbox."
                              : hasServices && hasProducts
                                ? bn
                                  ? "দাম/ফি, স্টক/প্যাকেজ ও বিস্তারিত তথ্যসহ প্রাইভেট মেসেজ পাঠাবে। এরপর ইনবক্স থেকেই অর্ডার বা বুকিং নেবে।"
                                  : "A private Messenger / Instagram message with price/fee, availability and details. The chat then takes orders or bookings in your Inbox."
                                : bn
                                  ? "দাম, স্টক ও ডেলিভারি তথ্যসহ প্রাইভেট মেসেজ পাঠাবে। এরপর ইনবক্স থেকেই অর্ডার নেবে।"
                                  : "A private Messenger / Instagram message with price, stock and delivery info. The chat then continues in your Inbox."} />
                  )}
                />
                <Separator />
                <FormField
                  control={form.control}
                  name="commentReplyCasual"
                  render={({ field }) => (
                    <SwitchRow icon={<Smile />} checked={field.value} onCheckedChange={field.onChange} title={bn ? "সাধারণ কমেন্টেও রিপ্লাই দিন" : "Reply to casual comments"} description={bn
                            ? `“Nice”, “Wow”, “সুন্দর” বা শুধু ইমোজির মতো কমেন্ট। বন্ধ রাখলে এসব কমেন্টে কোনো রিপ্লাই বা ইনবক্স মেসেজ যাবে না, ক্রেডিটও কাটবে না। (যেসব কমেন্ট নিজে থেকে বোঝা যায় না, সেগুলো চিনতে ছোট AI চেক লাগে: প্রতি ${localDigits(MODERATION_CHECKS_PER_CREDIT, "bn")}টি চেকে ১ ক্রেডিট।)`
                            : `Comments like “Nice”, “Wow” or just emojis. Off: they get no reply or inbox message and cost no credits. (Unclear comments need a tiny AI check: 1 credit per ${MODERATION_CHECKS_PER_CREDIT} checks.)`} />
                  )}
                />
                <FormField
                  control={form.control}
                  name="commentLike"
                  render={({ field }) => (
                    <SwitchRow icon={<ThumbsUp />} checked={field.value} onCheckedChange={field.onChange} title={bn ? "কমেন্টে লাইক দিন" : "Like comments"} description={bn
                            ? "পেজ থেকে কমেন্টে লাইক দেবে (খারাপ বা স্প্যাম কমেন্টে নয়)। শুধু Facebook-এ, Instagram এটা সাপোর্ট করে না। ক্রেডিট লাগে না।"
                            : "The Page likes each comment (never abusive or spam ones). Facebook only: Instagram does not allow it. Free."} />
                  )}
                />
                <FormField
                  control={form.control}
                  name="commentAutoHide"
                  render={({ field }) => (
                    <SwitchRow icon={<ShieldAlert />} checked={field.value} onCheckedChange={field.onChange} title={bn ? "খারাপ ও স্প্যাম কমেন্ট অটো-হাইড" : "Auto-hide abusive & spam comments"} description={bn
                            ? `গালাগালি, পেজকে ভুয়া/ফ্রড/বাটপার বলা, অন্য সেলারের বিজ্ঞাপন বা লিংক অটো-হাইড হবে। আপনাকে নোটিফিকেশন দেবে, কমেন্ট পেজে “হাইড করা” দেখাবে, চাইলে আনহাইড করতে পারবেন। কমেন্টকারী নিজে দেখতে পাবে, অন্যরা না। খারাপ কমেন্ট চিনতে ছোট একটি AI চেক লাগে: প্রতি ${localDigits(MODERATION_CHECKS_PER_CREDIT, "bn")}টি চেকে মাত্র ১ ক্রেডিট।`
                            : `Insults, calling your page fake/fraud, other sellers’ ads or links are hidden automatically. You get notified, the Comments page marks them “Hidden”, and you can unhide any. The commenter still sees it, others don’t. Spotting them takes a tiny AI check: just 1 credit per ${MODERATION_CHECKS_PER_CREDIT} checks.`} />
                  )}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 5: Notifications */}
          <TabsContent value="notifications" forceMount className="mt-0 data-[state=inactive]:hidden">
            <Card>
              <CardHeader>
                <CardTitle>{bn ? "নোটিফিকেশন" : "Notifications"}</CardTitle>
                <CardDescription>
                  {bn
                    ? "কোন নোটিফিকেশনে সাউন্ড আর ফোন/কম্পিউটারের সিস্টেম নোটিফিকেশন পাবেন তা বেছে নিন। বন্ধ করলেও নোটিফিকেশন অ্যাপের ভেতরে (বেল, ব্যাজ, পপআপ) দেখা যাবে, শুধু সাউন্ড আর সিস্টেম নোটিফিকেশন আসবে না।"
                    : "Choose which notifications play a sound and show a system (phone/desktop) alert. Turned-off ones still appear inside the app (bell, badges, toasts), just without sound or a system alert."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FormField
                  control={form.control}
                  name="mutedNotifications"
                  render={({ field }) => (
                    <div className="space-y-2.5">
                      {NOTIFICATION_TYPES.filter((t) => !(isCreator && t === "orders") && (t !== "team" || canChangeBusinessType)).map((type) => {
                        const label = NOTIFICATION_LABELS[type];
                        const muted = field.value.includes(type);
                        const Icon = NOTIFICATION_ICONS[type];
                        return (
                          <SwitchRow
                            key={type}
                            icon={<Icon />}
                            title={bn ? label.bn : label.en}
                            description={bn ? label.bnHint : label.enHint}
                            checked={!muted}
                            onCheckedChange={(on) =>
                              field.onChange(on ? field.value.filter((t) => t !== type) : [...field.value, type])
                            }
                          />
                        );
                      })}
                    </div>
                  )}
                />
                <QuietHoursFields form={form as unknown as UseFormReturn<QuietHoursValues>} bn={bn} className="mt-5" />
              </CardContent>
            </Card>
          </TabsContent>
          </fieldset>
        </Tabs>

        {!readOnly && (
          <SaveBar
            dirty={form.formState.isDirty}
            saving={form.formState.isSubmitting}
            bn={bn}
            onDiscard={() => form.reset()}
          />
        )}
      </form>

      <ConfirmDialog
        open={pendingBizType !== null}
        onOpenChange={(o) => !o && setPendingBizType(null)}
        title={bn ? "প্রোফাইলের ধরন পরিবর্তন করবেন?" : "Switch profile type?"}
        description={
          pendingBizType === "CONTENT_CREATOR"
            ? bn
              ? "কনটেন্ট ক্রিয়েটর মোডে গেলে AI আপনার আগের কোনো পণ্য, দাম, অর্ডার বা সার্ভিস নিয়ে কথা বলবে না এবং ড্যাশবোর্ডে পোস্ট রিসোর্স মেনু দেখাবে। নিশ্চিত করতে নিচে ক্লিক করুন (এরপর সেভ করুন চাপুন)।"
              : "Switching to Content Creator makes the AI completely ignore products, prices, orders, and services, and updates your dashboard for post resources. Click Confirm, then Save settings."
            : bn
              ? "ব্যবসা মোডে গেলে AI আপনার ক্রিয়েটর পোস্ট রিসোর্স ভুলে যাবে এবং নির্বাচিত ব্যবসার ধরন অনুযায়ী ড্যাশবোর্ড ও AI আচরণ পরিবর্তন হবে। নিশ্চিত করতে নিচে ক্লিক করুন (এরপর সেভ করুন চাপুন)।"
              : "Switching to Business mode makes the AI ignore creator post resources and updates your dashboard and AI behavior accordingly. Click Confirm, then Save settings."
        }
        confirmLabel={bn ? "হ্যাঁ, পরিবর্তন করুন" : "Confirm switch"}
        onConfirm={() => {
          if (pendingBizType) {
            form.setValue("businessType", pendingBizType, { shouldDirty: true, shouldValidate: true });
            toast.info(bn ? 'পরিবর্তনটি কার্যকর করতে নিচের "সেভ করুন" বাটনে ক্লিক করুন।' : 'Click "Save settings" below to apply this change.');
          }
          setPendingBizType(null);
        }}
      />
    </Form>
  );
}

/** One card-button setting: on/off switch, and the button text when on (empty = the default text). */
function CardButtonFields({
  form,
  bn,
  switchName,
  textName,
  title,
  fallback,
}: {
  form: UseFormReturn<SettingsInput>;
  bn: boolean;
  switchName: "productCardButton" | "serviceCardButton";
  textName: "productCardButtonText" | "serviceCardButtonText";
  title: string;
  fallback: string;
}) {
  const on = form.watch(switchName);
  return (
    <div className="space-y-3">
      <FormField
        control={form.control}
        name={switchName}
        render={({ field }) => (
          <SwitchRow icon={<MousePointerClick />} checked={field.value} onCheckedChange={field.onChange} title={title} description={bn
                  ? "AI যে পণ্য/সার্ভিসের কার্ড পাঠায় তাতে “বিস্তারিত” সবসময় থাকে। বন্ধ করলে এই বাটন দেখাবে না; কাস্টমার তখনো মেসেজ লিখে অর্ডার/বুকিং করতে পারবে।"
                  : "Cards the AI sends always have “Details”. Off: this button is hidden; customers can still order or book by writing a message."} />
        )}
      />
      {on && (
        <FormField
          control={form.control}
          name={textName}
          render={({ field }) => (
            <FormItem>
              <FormLabel>{bn ? "বাটনে কী লেখা থাকবে" : "Button text"}</FormLabel>
              <FormControl>
                <Input placeholder={fallback} maxLength={CARD_BUTTON_TEXT_MAX} {...field} value={field.value ?? ""} />
              </FormControl>
              <FormDescription>
                {bn
                  ? `খালি রাখলে “${fallback}” দেখাবে। সর্বোচ্চ ২০ অক্ষর (Messenger-এর সীমা)।`
                  : `Leave empty to show “${fallback}”. Up to 20 characters (Messenger's limit).`}
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
    </div>
  );
}

/** Business hours: the AI answers only inside the window; outside it, an optional free closed-hours message. */
function BusinessHoursFields({ form, bn }: { form: UseFormReturn<SettingsInput>; bn: boolean }) {
  const start = form.watch("aiHoursStart");
  const end = form.watch("aiHoursEnd");
  const startMin = timeToMinutes(start);
  const endMin = timeToMinutes(end);
  const lang = bn ? "bn" : "en";
  return (
    <FormField
      control={form.control}
      name="aiHoursEnabled"
      render={({ field }) => (
        <SwitchRow
          icon={<Clock />}
          checked={field.value}
          onCheckedChange={field.onChange}
          title={bn ? "ব্যবসার সময় (AI শুধু এই সময়ে উত্তর দেবে)" : "Business hours (the AI replies only then)"}
          description={
            bn
              ? "বাংলাদেশ সময় ধরে। সময়ের বাইরে AI চ্যাট বা কমেন্টের উত্তর দেবে না, আপনাকে নোটিফিকেশন দেবে, আর চাইলে কাস্টমার একটা ফ্রি মেসেজ পাবে। খারাপ কমেন্ট হাইড তখনো চলবে।"
              : "Bangladesh time. Outside these hours the AI answers no chats or comments, you get notified, and customers can get a free message. Hiding abusive comments keeps working."
          }
        >
          <div className="space-y-4">
            <div className="space-y-1.5">
              <TimeRangeField
                bn={bn}
                start={start}
                end={end}
                onStartChange={(v) => form.setValue("aiHoursStart", v, { shouldDirty: true, shouldValidate: true })}
                onEndChange={(v) => form.setValue("aiHoursEnd", v, { shouldDirty: true, shouldValidate: true })}
              />
              {startMin !== null && endMin !== null && startMin !== endMin && (
                <p className="text-xs text-slate-400">
                  {bn
                    ? `AI চালু থাকবে ${formatClock(startMin, lang)} থেকে ${formatClock(endMin, lang)} পর্যন্ত${endMin < startMin ? " (রাত পেরিয়ে)" : ""}।`
                    : `The AI works from ${formatClock(startMin, lang)} to ${formatClock(endMin, lang)}${endMin < startMin ? " (overnight)" : ""}.`}
                </p>
              )}
              <FormField control={form.control} name="aiHoursEnd" render={() => <FormItem><FormMessage /></FormItem>} />
            </div>
            <FormField
              control={form.control}
              name="offHoursMessage"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{bn ? "বন্ধের সময় কাস্টমার যে মেসেজ পাবে" : "Message customers get when you're closed"}</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={3}
                      maxLength={SHORT_TEXT_MAX}
                      placeholder={
                        bn
                          ? "যেমন: ধন্যবাদ! আমরা এখন বন্ধ, সকাল ১০টায় খুলেই উত্তর দেব। 🙏"
                          : "e.g. Thanks! We're closed now and will reply when we open at 10 AM. 🙏"
                      }
                      {...field}
                      value={field.value ?? ""}
                    />
                  </FormControl>
                  <FormDescription>
                    {bn
                      ? "একই কাস্টমার ১২ ঘণ্টায় একবারই পাবে, ক্রেডিট লাগে না। খালি রাখলে কোনো মেসেজ যাবে না।"
                      : "Each customer gets it at most once every 12 hours, free. Leave empty to send nothing."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </SwitchRow>
      )}
    />
  );
}

/** Daily credit limit and the low-credit warning level. */
function CreditControlFields({ form, bn }: { form: UseFormReturn<SettingsInput>; bn: boolean }) {
  return (
    <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
      <div className="mb-4 flex items-start gap-3.5">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-slate-400">
          <Gauge className="h-[18px] w-[18px]" />
        </span>
        <div>
          <p className="text-sm font-semibold leading-snug text-white">{bn ? "ক্রেডিট খরচের নিয়ন্ত্রণ" : "Credit spending controls"}</p>
          <p className="mt-1 text-[0.8rem] leading-relaxed text-slate-400">
            {bn
              ? "হঠাৎ অনেক মেসেজ এলেও যেন সব ক্রেডিট একদিনে শেষ না হয়।"
              : "So a sudden rush of messages can't use up all your credits in one day."}
          </p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          control={form.control}
          name="dailyCreditLimit"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{bn ? "দিনে সর্বোচ্চ ক্রেডিট খরচ" : "Most credits per day"}</FormLabel>
              <FormControl>
                <NumberInput placeholder={bn ? "০ = কোনো সীমা নেই" : "0 = no limit"} {...field} />
              </FormControl>
              <FormDescription>
                {bn
                  ? "০ রাখলে সীমা নেই। সীমা পূর্ণ হলে রাত ১২টা পর্যন্ত AI থামবে, চ্যাট আপনার জন্য অপেক্ষা করবে।"
                  : "0 = no limit. When reached, the AI pauses until midnight and chats wait for your team."}
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="lowCreditThreshold"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{bn ? "কম ক্রেডিটের সতর্কবার্তা" : "Low-credit warning at"}</FormLabel>
              <FormControl>
                <NumberInput placeholder="30" {...field} />
              </FormControl>
              <FormDescription>
                {bn
                  ? "ব্যালান্স এর নিচে নামলে নোটিফিকেশন পাবেন। ০ রাখলে শুধু পুরো শেষ হলে জানাবে।"
                  : "You're notified when the balance drops below this. 0 = only when it runs out."}
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </div>
  );
}
