"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Bot, Headset, Loader2, Mail, Megaphone, MessageCircle, Phone, Save, Send } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { handleActionResult } from "@/lib/form-feedback";
import { makeSupportSettingsSchema, type SupportSettingsInput } from "@/lib/validations/billing";
import { saveSupportSettingsAction } from "@/server/actions/billing";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

export function SupportSettingsForm({
  initial,
  lang = "en",
}: {
  initial: SupportSettingsInput;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();

  const form = useForm<SupportSettingsInput>({
    resolver: zodResolver(makeSupportSettingsSchema(lang)),
    mode: "onChange",
    defaultValues: initial,
  });

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await saveSupportSettingsAction(values);
    if (handleActionResult(res, form)) {
      router.refresh();
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Headset className="h-4 w-4 text-[#7db4ff]" />
          {bn ? "সাপোর্ট ও যোগাযোগের মাধ্যম" : "Support & contact channels"}
        </CardTitle>
        <CardDescription>
          {bn
            ? "এখানে যে নম্বর বা আইডি সেভ করবেন, তা সব মার্চেন্টের ড্যাশবোর্ড ও ক্রেডিট পেজে সরাসরি দেখা যাবে।"
            : "Numbers and handles saved here will be visible to all merchants in their dashboard and credits page."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="supportPhone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-sky-400" />
                      {bn ? "ফোন নম্বর" : "Phone number"}
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="017XXXXXXXX" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="whatsappNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-1.5">
                      <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                      {bn ? "WhatsApp নম্বর" : "WhatsApp number"}
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="017XXXXXXXX" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="telegramHandle"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-1.5">
                      <Send className="h-3.5 w-3.5 text-sky-400" />
                      {bn ? "Telegram ইউজারনেম বা লিংক" : "Telegram username or link"}
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="your_username বা +88017XXXXXXXX" {...field} />
                    </FormControl>
                    <FormDescription>
                      {bn ? "@ ছাড়া ইউজারনেম লিখুন (যেমন: omnichat_support)" : "Enter username without @ (e.g. omnichat_support)"}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="supportEmail"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-violet-400" />
                      {bn ? "সাপোর্ট ইমেইল" : "Support email"}
                    </FormLabel>
                    <FormControl>
                      <Input type="email" placeholder="support@yourdomain.com" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

              <FormField
                control={form.control}
                name="supportNote"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{bn ? "সাপোর্ট সময় বা নোট (ঐচ্ছিক)" : "Support hours / note (optional)"}</FormLabel>
                    <FormControl>
                      <Input placeholder={bn ? "যেমন: প্রতিদিন সকাল ১০টা – রাত ১০টা" : "e.g. Daily 10 AM – 10 PM"} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="aiBudgetUsd"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{bn ? "Gemini / OpenAI মোট ক্রেডিট (USD)" : "Gemini / OpenAI total credit (USD)"}</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" min="0" placeholder={bn ? "যেমন: 300 বা 10" : "e.g. 300 or 10"} {...field} />
                    </FormControl>
                    <FormDescription>
                      {bn
                        ? "আপনার Gemini/OpenAI অ্যাকাউন্টের মোট ক্রেডিট ($) দিলে ওভারভিউতে বাকি ব্যালেন্স দেখাবে।"
                        : "Set your Gemini/OpenAI credit balance ($) to track remaining budget on the overview."}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

            <FormField
              control={form.control}
              name="supportAiPrompt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-1.5">
                    <Bot className="h-3.5 w-3.5 text-[#a78bff]" />
                    {bn ? "সাপোর্ট AI নির্দেশনা (AI কীভাবে উত্তর দেবে)" : "Support AI instructions (how AI should reply)"}
                  </FormLabel>
                  <FormControl>
                    <Textarea
                      rows={5}
                      placeholder={
                        bn
                          ? "যেমন: আমাদের সার্ভিস চার্জ বা বিকাশ নিয়ম, ডিসকাউন্ট অফার, কখন অ্যাডমিনের কাছে হ্যান্ডওভার করবে — এখানে লিখে দিন..."
                          : "e.g. Pricing rules, special offers, tone, and when to hand over to an admin..."
                      }
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    {bn
                      ? "মার্চেন্টরা চ্যাট আইকন থেকে প্রশ্ন করলে AI এই নির্দেশনা মেনে উত্তর দেবে।"
                      : "The floating support chat AI follows these instructions when answering merchants."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-medium text-white">
                  <Megaphone className="h-4 w-4 text-amber-400" />
                  <span>{bn ? "গ্লোবাল অ্যানাউন্সমেন্ট / নোটিশ ব্যানার" : "Global announcement banner"}</span>
                </div>
                <FormField
                  control={form.control}
                  name="announcementActive"
                  render={({ field }) => (
                    <FormItem className="flex items-center gap-2 space-y-0">
                      <FormLabel className="cursor-pointer text-xs text-slate-300">
                        {field.value ? (bn ? "চালু" : "Active") : bn ? "বন্ধ" : "Off"}
                      </FormLabel>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="announcementText"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Input
                        placeholder={
                          bn
                            ? "যেমন: গ্রোথ প্যাকেজে পাচ্ছেন ১২০০ ক্রেডিট! আজই টপ-আপ করুন।"
                            : "e.g. Scheduled maintenance tonight at 2:00 AM BST."
                        }
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>
                      {bn
                        ? "চালু থাকলে সব মার্চেন্টের ড্যাশবোর্ডের উপরে এই নোটিশ দেখাবে।"
                        : "Shown at the top of every merchant dashboard when enabled."}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? <Loader2 className="animate-spin" /> : <Save />}
                {bn ? "সেটিংস সেভ করুন" : "Save settings"}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
