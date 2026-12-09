"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, Loader2 } from "lucide-react";
import type { Workspace } from "@prisma/client";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { NumberInput } from "@/components/shared/number-input";
import { handleActionResult, handleInvalidForm } from "@/lib/form-feedback";
import { settingsSchema, type SettingsInput } from "@/lib/validations/settings";
import { updateSettingsAction } from "@/server/actions/settings";

export function SettingsForm({ workspace }: { workspace: Workspace }) {
  const router = useRouter();
  const initialPolicy = workspace.paymentPolicy ?? "";
  const [codEnabled, setCodEnabled] = useState(() => !initialPolicy || /cash|cod|ক্যাশ/i.test(initialPolicy));
  const [bkashAdvance, setBkashAdvance] = useState(() => /bkash|nagad|advance|বিকাশ|অগ্রিম/i.test(initialPolicy));

  const form = useForm<SettingsInput>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      name: workspace.name ?? "",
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
    if (nextCod) parts.push("Cash on Delivery available (ক্যাশ অন ডেলিভারি)।");
    if (nextBkash) parts.push("Outside Dhaka requires 100 BDT bKash/Nagad advance.");
    form.setValue("paymentPolicy", parts.join(" "), { shouldDirty: true });
  }

  const onSubmit = form.handleSubmit(async (values) => {
    const result = await updateSettingsAction(values);
    if (handleActionResult(result, form)) {
      form.reset(values);
      router.refresh();
    }
  }, handleInvalidForm);

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="space-y-6" noValidate>
        <Card>
          <CardHeader>
            <CardTitle lang="bn">দোকানের তথ্য (Business Profile)</CardTitle>
            <CardDescription lang="bn">
              জটিল প্রম্পট লেখার দরকার নেই—নিচের সহজ তথ্যগুলো দিন, AI নিজেই কাস্টমারদের সাথে কথা বলবে।
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>দোকানের নাম (Business Name)</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Rakib's Gadget Hub" {...field} />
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
                    <FormLabel>ব্যবসার ধরন (Business Type)</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl data-field="businessType">
                        <SelectTrigger>
                          <SelectValue placeholder="ব্যবসার ধরন বাছাই করুন" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="PRODUCT_STORE">Product Store (পণ্য বিক্রি)</SelectItem>
                        <SelectItem value="SERVICE_BUSINESS">Service Business (সার্ভিস)</SelectItem>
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
                    <FormLabel>কাস্টমার সম্বোধন (Greeting Tone)</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl data-field="customerTone">
                        <SelectTrigger>
                          <SelectValue placeholder="সম্বোধন বাছাই করুন" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="FRIENDLY">ভাইয়া / আপু (Friendly)</SelectItem>
                        <SelectItem value="FORMAL">স্যার / ম্যাম (Formal)</SelectItem>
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
                    <FormLabel>রিপ্লাইয়ের ভাষা (Reply Language)</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl data-field="language">
                        <SelectTrigger>
                          <SelectValue placeholder="ভাষা বাছাই করুন" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="AUTO">Auto (Bangla / Banglish / English)</SelectItem>
                        <SelectItem value="BANGLA">বাংলা (Bangla)</SelectItem>
                        <SelectItem value="BANGLISH">Banglish (Bangla in English letters)</SelectItem>
                        <SelectItem value="ENGLISH">English</SelectItem>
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
                  <FormLabel>দোকান সম্পর্কে (About Business)</FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder="e.g. আমরা ১০০% অরিজিনাল মোবাইল এক্সেসরিজ ও গ্যাজেট বিক্রি করি। মিরপুর-১০, ঢাকা।" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle lang="bn">ডেলিভারি চার্জ ও পেমেন্ট নিয়ম</CardTitle>
            <CardDescription lang="bn">AI এই হিসাব অনুযায়ী কাস্টমারকে ডেলিভারি চার্জ ও মোট দাম বলবে।</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="deliveryChargeInsideDhaka"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>ঢাকার ভেতরে ডেলিভারি (৳)</FormLabel>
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
                    <FormLabel>ঢাকার ভেতরে সময়</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. 1-2 days" {...field} />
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
                    <FormLabel>ঢাকার বাইরে ডেলিভারি (৳)</FormLabel>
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
                    <FormLabel>ঢাকার বাইরে সময়</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. 2-3 days" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
              <p className="mb-2.5 text-xs font-medium text-slate-300" lang="bn">
                সহজ পেমেন্ট অপশন (ট্যাপ করে সিলেক্ট করুন):
              </p>
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={codEnabled}
                    onChange={(e) => syncPaymentCheckboxes(e.target.checked, bkashAdvance)}
                    className="h-4 w-4 rounded border-white/20 accent-indigo-600"
                  />
                  <span>Cash on Delivery (COD)</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={bkashAdvance}
                    onChange={(e) => syncPaymentCheckboxes(codEnabled, e.target.checked)}
                    className="h-4 w-4 rounded border-white/20 accent-indigo-600"
                  />
                  <span>bKash / Nagad অগ্রিম</span>
                </label>
              </div>
            </div>

            <FormField
              control={form.control}
              name="paymentPolicy"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>পেমেন্ট ও অগ্রিম নিয়ম (Payment Policy)</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="Cash on Delivery available. Outside Dhaka requires 100 BDT bKash advance." {...field} />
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
                  <FormLabel>রিটার্ন ও এক্সচেঞ্জ নিয়ম (Return Policy)</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="e.g. ৭ দিনের মধ্যে কোনো সমস্যা থাকলে রিপ্লেসমেন্ট। পণ্য অবশ্যই অব্যবহৃত হতে হবে।" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle lang="bn">জরুরি সাপোর্ট ও AI কন্ট্রোল</CardTitle>
            <CardDescription lang="bn">কাস্টমার মানুষের সাথে কথা বলতে চাইলে এই সাপোর্ট নম্বর দেওয়া হবে।</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="supportPhone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>জরুরি সাপোর্ট নম্বর (Support Phone)</FormLabel>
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
                    <FormLabel>ফলব্যাক মেসেজ (Fallback Message)</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. একজন প্রতিনিধি শীঘ্রই আপনার সাথে যোগাযোগ করবেন।" {...field} />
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
                    <FormLabel>AI Auto-Reply চালু রাখুন</FormLabel>
                    <FormDescription>বন্ধ করলে সব মেসেজের উত্তর আপনাকে ইনবক্স থেকে ম্যানুয়ালি দিতে হবে।</FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />

            <details className="rounded-lg border border-white/10 bg-white/[0.02] px-3.5 py-2.5">
              <summary className="flex cursor-pointer items-center justify-between text-xs font-medium text-muted-foreground">
                <span>অতিরিক্ত নির্দেশনা (ঐচ্ছিক / Advanced)</span>
                <ChevronDown className="h-4 w-4" />
              </summary>
              <div className="mt-3">
                <FormField
                  control={form.control}
                  name="aiInstructions"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <Textarea
                          rows={3}
                          placeholder="e.g. প্রথম মেসেজে 'আসসালামু আলাইকুম' বলবে। ডিসকাউন্ট চাইলে টিমের সাথে কথা বলতে বলবে।"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </details>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Facebook & Instagram Comments</CardTitle>
            <CardDescription>
              পোস্টে কেউ কমেন্ট করলে AI নাম ধরে কমেন্টে রিপ্লাই দেবে এবং ইনবক্সে বিস্তারিত পাঠাবে (প্রতি কমেন্টে ১ ক্রেডিট)।
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              control={form.control}
              name="commentPublicReply"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <FormLabel>কমেন্টের নিচে পাবলিক রিপ্লাই</FormLabel>
                    <FormDescription>কমেন্টকারীর নাম ধরে ছোট একটি রিপ্লাই (@username on Instagram)।</FormDescription>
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
                  <FormLabel>নির্দিষ্ট পাবলিক রিপ্লাই (ঐচ্ছিক)</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="e.g. {name}, আপনার ইনবক্সে বিস্তারিত পাঠিয়ে দিয়েছি ✅ অনুগ্রহ করে চেক করুন।" {...field} />
                  </FormControl>
                  <FormDescription>
                    <code>{"{name}"}</code> দিলে কমেন্টকারীর নাম বসবে। খালি রাখলে AI নিজেই রিপ্লাই লিখবে।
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
                    <FormLabel>ইনবক্সে বিস্তারিত পাঠান</FormLabel>
                    <FormDescription>
                      দাম, স্টক ও ডেলিভারি তথ্যসহ প্রাইভেট মেসেজ পাঠাবে। এরপর ইনবক্স থেকেই অর্ডার নেবে।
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

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={!form.formState.isDirty || form.formState.isSubmitting} onClick={() => form.reset()}>
            Discard changes
          </Button>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
            Save settings
          </Button>
        </div>
      </form>
    </Form>
  );
}
