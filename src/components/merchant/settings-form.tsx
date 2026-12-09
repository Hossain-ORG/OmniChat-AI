"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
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
import { handleActionResult } from "@/lib/form-feedback";
import { settingsSchema, type SettingsInput } from "@/lib/validations/settings";
import { updateSettingsAction } from "@/server/actions/settings";

export function SettingsForm({ workspace }: { workspace: Workspace }) {
  const router = useRouter();
  const form = useForm<SettingsInput>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      name: workspace.name,
      language: workspace.language,
      businessDescription: workspace.businessDescription ?? "",
      deliveryChargeInsideDhaka: workspace.deliveryChargeInsideDhaka,
      deliveryChargeOutsideDhaka: workspace.deliveryChargeOutsideDhaka,
      paymentPolicy: workspace.paymentPolicy ?? "",
      returnPolicy: workspace.returnPolicy ?? "",
      aiInstructions: workspace.aiInstructions ?? "",
      aiEnabled: workspace.aiEnabled,
      commentPublicReply: workspace.commentPublicReply,
      commentInboxMessage: workspace.commentInboxMessage,
      commentReplyTemplate: workspace.commentReplyTemplate ?? "",
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    const result = await updateSettingsAction(values);
    if (handleActionResult(result, form)) {
      form.reset(values);
      router.refresh();
    }
  });

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="space-y-6" noValidate>
        <Card>
          <CardHeader>
            <CardTitle>Business profile</CardTitle>
            <CardDescription>How the AI introduces and describes your shop.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Business name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Rakib's Gadget Hub" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="language"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>AI reply language</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Choose a language" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="AUTO">Auto — match the customer</SelectItem>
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
                  <FormLabel>About the business</FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder="e.g. 100% original mobile accessories with home delivery all over Bangladesh. Shop in Mirpur-10, Dhaka." {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Delivery & payment</CardTitle>
            <CardDescription>Used by the AI to quote totals and by the order engine to calculate delivery charges.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="deliveryChargeInsideDhaka"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Delivery inside Dhaka (৳)</FormLabel>
                    <FormControl>
                      <NumberInput placeholder="e.g. 60" {...field} />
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
                    <FormLabel>Delivery outside Dhaka (৳)</FormLabel>
                    <FormControl>
                      <NumberInput placeholder="e.g. 120" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="paymentPolicy"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Payment policy</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="e.g. সারা বাংলাদেশে ক্যাশ অন ডেলিভারি। ঢাকার বাইরে ডেলিভারি চার্জ bKash এ অগ্রিম।" {...field} />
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
                  <FormLabel>Return / exchange policy</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="e.g. 7 diner moddhe manufacturing defect hole replacement. Unused & original box e thakte hobe." {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>AI behaviour</CardTitle>
            <CardDescription>Fine-tune tone and rules. The AI never invents prices or policies.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              control={form.control}
              name="aiInstructions"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Extra instructions</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={4}
                      placeholder="e.g. Always greet with 'Assalamu Alaikum'. Delivery takes 1-2 days inside Dhaka. Never promise discounts — ask the team."
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>Tone, upsell rules, FAQs, or things the AI must never say.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Separator />
            <FormField
              control={form.control}
              name="aiEnabled"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <FormLabel>AI auto-reply</FormLabel>
                    <FormDescription>Turn off to answer every channel manually from the inbox.</FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Facebook & Instagram comments</CardTitle>
            <CardDescription>
              When someone comments on your post, the AI replies under the comment by name and sends the full answer to their inbox. 1 credit per comment.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              control={form.control}
              name="commentPublicReply"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <FormLabel>Reply under the comment</FormLabel>
                    <FormDescription>A short public reply that addresses the person by name (@username on Instagram).</FormDescription>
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
                  <FormLabel>Fixed public reply (optional)</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="e.g. {name}, apnar inbox e details pathiye diyechi ✅ please check korun." {...field} />
                  </FormControl>
                  <FormDescription>
                    <code>{"{name}"}</code> becomes the commenter's first name. Leave empty to let the AI write each reply.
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
                    <FormLabel>Send details to their inbox</FormLabel>
                    <FormDescription>
                      A private Messenger / Instagram message with price, stock and delivery info. The chat then continues in your Inbox.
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
