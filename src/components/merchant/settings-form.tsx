"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Bot, ChevronDown, Loader2, MessageSquareText, Store, Truck } from "lucide-react";
import type { Workspace } from "@prisma/client";
import type { Lang } from "@/lib/i18n";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NumberInput } from "@/components/shared/number-input";
import { ImageUploader } from "@/components/shared/image-uploader";
import { withTopLoader } from "@/components/shared/top-loader";
import { handleActionResult, handleInvalidForm } from "@/lib/form-feedback";
import { getSettingsSchema, type SettingsInput } from "@/lib/validations/settings";
import { updateSettingsAction } from "@/server/actions/settings";

type TabKey = "profile" | "delivery" | "support" | "comments";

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
  paymentPolicy: "delivery",
  returnPolicy: "delivery",
  supportPhone: "support",
  fallbackMessage: "support",
  aiEnabled: "support",
  aiInstructions: "support",
  commentPublicReply: "comments",
  commentReplyTemplate: "comments",
  commentInboxMessage: "comments",
};

export function SettingsForm({ workspace, lang }: { workspace: Workspace; lang: Lang }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("profile");

  const initialPolicy = workspace.paymentPolicy ?? "";
  const [codEnabled, setCodEnabled] = useState(() => !initialPolicy || /cash|cod|ক্যাশ/i.test(initialPolicy));
  const [bkashAdvance, setBkashAdvance] = useState(() => /bkash|nagad|advance|বিকাশ|অগ্রিম/i.test(initialPolicy));

  const form = useForm<SettingsInput>({
    resolver: zodResolver(getSettingsSchema(lang)),
    mode: "onChange",
    defaultValues: {
      name: workspace.name ?? "",
      logoUrl: workspace.logoUrl ?? "",
      businessType: workspace.businessType ?? "PRODUCT_STORE",
      customerTone: workspace.customerTone ?? "FRIENDLY",
      language: workspace.language ?? "AUTO",
      businessDescription: workspace.businessDescription ?? "",
      deliveryChargeInsideDhaka: workspace.deliveryChargeInsideDhaka ?? 60,
      deliveryChargeOutsideDhaka: workspace.deliveryChargeOutsideDhaka ?? 120,
      deliveryTimeInsideDhaka: workspace.deliveryTimeInsideDhaka ?? "1-2 days",
      deliveryTimeOutsideDhaka: workspace.deliveryTimeOutsideDhaka ?? "2-3 days",
      paymentPolicy: workspace.paymentPolicy ?? "",
      returnPolicy: workspace.returnPolicy ?? "",
      supportPhone: workspace.supportPhone ?? "",
      fallbackMessage: workspace.fallbackMessage ?? "",
      aiInstructions: workspace.aiInstructions ?? "",
      aiEnabled: workspace.aiEnabled ?? true,
      commentPublicReply: workspace.commentPublicReply ?? true,
      commentInboxMessage: workspace.commentInboxMessage ?? true,
      commentReplyTemplate: workspace.commentReplyTemplate ?? "",
    },
  });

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
        <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)} className="space-y-4">
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-4">
            <TabsTrigger value="profile" className="gap-1.5 py-2">
              <Store className="h-3.5 w-3.5" />
              {bn ? "বিজনেস প্রোফাইল" : "Business Profile"}
            </TabsTrigger>
            <TabsTrigger value="delivery" className="gap-1.5 py-2">
              <Truck className="h-3.5 w-3.5" />
              {bn ? "ডেলিভারি ও পেমেন্ট" : "Delivery & Payment"}
            </TabsTrigger>
            <TabsTrigger value="support" className="gap-1.5 py-2">
              <Bot className="h-3.5 w-3.5" />
              {bn ? "সাপোর্ট ও AI" : "Support & AI"}
            </TabsTrigger>
            <TabsTrigger value="comments" className="gap-1.5 py-2">
              <MessageSquareText className="h-3.5 w-3.5" />
              {bn ? "কমেন্ট রিপ্লাই" : "Comments"}
            </TabsTrigger>
          </TabsList>

          {/* Tab 1: Business Profile */}
          <TabsContent value="profile" forceMount className="mt-0 data-[state=inactive]:hidden">
            <Card>
              <CardHeader>
                <CardTitle>{bn ? "বিজনেস প্রোফাইল" : "Business profile"}</CardTitle>
                <CardDescription>
                  {bn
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
                      <FormLabel>{bn ? "বিজনেস লোগো" : "Organization logo"}</FormLabel>
                      <FormControl>
                        <ImageUploader
                          kind="workspace"
                          lockSquare
                          lang={lang}
                          value={field.value ?? ""}
                          onChange={field.onChange}
                          savedUrl={workspace.logoUrl}
                          nameHint={form.watch("name")}
                          label={bn ? "বিজনেস লোগো আপলোড ও ক্রপ করুন" : "Upload & crop business logo"}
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
                        <FormLabel>{bn ? "বিজনেসের নাম" : "Business name"}</FormLabel>
                        <FormControl>
                          <Input placeholder={bn ? "যেমন: রাকিব'স গ্যাজেট হাব" : "e.g. Rakib's Gadget Hub"} {...field} />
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
                        <FormLabel>{bn ? "ব্যবসার ধরন" : "Business type"}</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl data-field="businessType">
                            <SelectTrigger>
                              <SelectValue placeholder={bn ? "ব্যবসার ধরন বাছাই করুন" : "Choose business type"} />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="PRODUCT_STORE">{bn ? "পণ্য বিক্রি" : "Product Store"}</SelectItem>
                            <SelectItem value="SERVICE_BUSINESS">{bn ? "সার্ভিস ব্যবসা" : "Service Business"}</SelectItem>
                          </SelectContent>
                        </Select>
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
                        <FormLabel>{bn ? "কাস্টমার সম্বোধন" : "Customer greeting tone"}</FormLabel>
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
                            <SelectItem value="AUTO">{bn ? "অটো (কাস্টমারের ভাষা অনুযায়ী)" : "Auto (Match customer language)"}</SelectItem>
                            <SelectItem value="BANGLA">{bn ? "শুধু বাংলা" : "Bangla script"}</SelectItem>
                            <SelectItem value="BANGLISH">{bn ? "বাংলিশ (ইংরেজি অক্ষরে বাংলা)" : "Banglish"}</SelectItem>
                            <SelectItem value="ENGLISH">{bn ? "ইংরেজি" : "English"}</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="businessDescription"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "বিজনেস সম্পর্কে" : "About the business"}</FormLabel>
                      <FormControl>
                        <Textarea
                          rows={3}
                          maxCount={1500}
                          placeholder={
                            bn
                              ? "যেমন: আমরা ১০০% অরিজিনাল মোবাইল এক্সেসরিজ ও গ্যাজেট বিক্রি করি। মিরপুর-১০, ঢাকা।"
                              : "e.g. 100% original mobile accessories with home delivery all over Bangladesh. Shop in Mirpur-10, Dhaka."
                          }
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 2: Delivery & Payment */}
          <TabsContent value="delivery" forceMount className="mt-0 data-[state=inactive]:hidden">
            <Card>
              <CardHeader>
                <CardTitle>{bn ? "ডেলিভারি চার্জ ও পেমেন্ট নিয়ম" : "Delivery charges, timeline & payment"}</CardTitle>
                <CardDescription>
                  {bn
                    ? "AI এই হিসাব অনুযায়ী কাস্টমারকে ডেলিভারি চার্জ ও মোট দাম বলবে।"
                    : "Used by the AI to quote delivery times and calculate order totals automatically."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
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

                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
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
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "পেমেন্ট ও অগ্রিম নিয়ম" : "Payment & advance policy"}</FormLabel>
                      <FormControl>
                        <Textarea
                          rows={2}
                          maxCount={1000}
                          placeholder={
                            bn
                              ? "যেমন: সারা বাংলাদেশে ক্যাশ অন ডেলিভারি। ঢাকার বাইরে ১০০ টাকা বিকাশ অগ্রিম।"
                              : "Cash on Delivery available. Outside Dhaka requires 100 BDT bKash advance."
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
                  name="returnPolicy"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "রিটার্ন ও এক্সচেঞ্জ নিয়ম" : "Return / exchange policy"}</FormLabel>
                      <FormControl>
                        <Textarea
                          rows={2}
                          maxCount={1000}
                          placeholder={
                            bn
                              ? "যেমন: ৭ দিনের মধ্যে কোনো সমস্যা থাকলে রিপ্লেসমেন্ট। পণ্য অবশ্যই অব্যবহৃত হতে হবে।"
                              : "e.g. 7-day replacement for manufacturing defects. Product must be unused and in original box."
                          }
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>
          </TabsContent>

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
                    <FormItem className="flex items-center justify-between gap-4">
                      <div className="space-y-1">
                        <FormLabel>{bn ? "AI অটো-রিপ্লাই চালু রাখুন" : "AI auto-reply"}</FormLabel>
                        <FormDescription>
                          {bn
                            ? "বন্ধ করলে সব মেসেজের উত্তর আপনাকে ইনবক্স থেকে ম্যানুয়ালি দিতে হবে।"
                            : "Turn off to answer every channel manually from the inbox."}
                        </FormDescription>
                      </div>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="aiInstructions"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "অতিরিক্ত নির্দেশনা (ঐচ্ছিক)" : "Extra instructions (optional)"}</FormLabel>
                      <FormControl>
                        <Textarea
                          rows={3}
                          maxCount={2000}
                          placeholder={
                            bn
                              ? "যেমন: প্রথম মেসেজে 'আসসালামু আলাইকুম' বলবে। ডিসকাউন্ট চাইলে টিমের সাথে কথা বলতে বলবে।"
                              : "e.g. Always greet with 'Assalamu Alaikum'. Never promise discounts — ask the team."
                          }
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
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
                    ? "পোস্টে কেউ কমেন্ট করলে AI নাম ধরে কমেন্টে রিপ্লাই দেবে এবং ইনবক্সে বিস্তারিত পাঠাবে (প্রতি কমেন্টে ১ ক্রেডিট)।"
                    : "When someone comments on your post, the AI replies under the comment by name and sends full details to their inbox (1 credit per comment)."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="commentPublicReply"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between gap-4">
                      <div className="space-y-1">
                        <FormLabel>{bn ? "কমেন্টের নিচে পাবলিক রিপ্লাই" : "Reply under the comment"}</FormLabel>
                        <FormDescription>
                          {bn
                            ? "কমেন্টকারীর নাম ধরে ছোট একটি রিপ্লাই (@username on Instagram)।"
                            : "A short public reply addressing the commenter by name (@username on Instagram)."}
                        </FormDescription>
                      </div>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="commentReplyTemplate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "নির্দিষ্ট পাবলিক রিপ্লাই (ঐচ্ছিক)" : "Fixed public reply (optional)"}</FormLabel>
                      <FormControl>
                        <Textarea
                          rows={2}
                          maxCount={300}
                          placeholder={
                            bn
                              ? "যেমন: {name}, আপনার ইনবক্সে বিস্তারিত পাঠিয়ে দিয়েছি ✅ অনুগ্রহ করে চেক করুন।"
                              : "e.g. {name}, we have sent the details to your inbox ✅ please check."
                          }
                          {...field}
                        />
                      </FormControl>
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
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Separator />
                <FormField
                  control={form.control}
                  name="commentInboxMessage"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between gap-4">
                      <div className="space-y-1">
                        <FormLabel>{bn ? "ইনবক্সে বিস্তারিত পাঠান" : "Send details to their inbox"}</FormLabel>
                        <FormDescription>
                          {bn
                            ? "দাম, স্টক ও ডেলিভারি তথ্যসহ প্রাইভেট মেসেজ পাঠাবে। এরপর ইনবক্স থেকেই অর্ডার নেবে।"
                            : "A private Messenger / Instagram message with price, stock and delivery info. The chat then continues in your Inbox."}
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
          </TabsContent>
        </Tabs>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={!form.formState.isDirty || form.formState.isSubmitting} onClick={() => form.reset()}>
            {bn ? "পরিবর্তন বাতিল" : "Discard changes"}
          </Button>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
            {bn ? "সেভ করুন" : "Save settings"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
