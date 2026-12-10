"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Send } from "lucide-react";
import { Form, FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { handleActionResult } from "@/lib/form-feedback";
import { withTopLoader } from "@/components/shared/top-loader";
import type { Lang } from "@/lib/i18n";
import { agentReplySchema, type AgentReplyInput } from "@/lib/validations/inbox";
import { sendAgentReplyAction } from "@/server/actions/inbox";

export function ReplyBox({ conversationId, lang = "en" }: { conversationId: string; lang?: Lang }) {
  const bn = lang === "bn";
  const router = useRouter();
  const form = useForm<AgentReplyInput>({ resolver: zodResolver(agentReplySchema), defaultValues: { conversationId, text: "" } });

  const onSubmit = form.handleSubmit(async (values) => {
    const result = await withTopLoader(() => sendAgentReplyAction(values));
    if (handleActionResult(result, form, bn ? "রিপ্লাই পাঠানো হয়েছে" : "Reply sent")) {
      form.reset({ conversationId, text: "" });
      router.refresh();
    }
  });

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="border-t bg-card p-3" noValidate>
        <FormField
          control={form.control}
          name="text"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center gap-2.5">
                <FormControl>
                  <Textarea
                    rows={2}
                    maxLength={2000}
                    showCount={false}
                    className="min-h-[54px] resize-none rounded-xl border-white/10 bg-white/[0.04] text-sm text-slate-100 placeholder:text-slate-400"
                    placeholder={
                      bn
                        ? "মার্চেন্ট হিসেবে উত্তর লিখুন… (মেসেজ পাঠালে এই চ্যাটে AI থেমে যাবে)"
                        : "Reply as merchant… e.g. “Ji apu, ajkei parcel pathiye dicchi 😊” (sending pauses the AI)"
                    }
                    {...field}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void onSubmit();
                      }
                    }}
                  />
                </FormControl>
                <Button
                  type="submit"
                  className="h-[54px] shrink-0 gap-2 rounded-xl px-5 font-semibold"
                  disabled={form.formState.isSubmitting}
                  aria-label="Send reply"
                >
                  {form.formState.isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  <span>{bn ? "পাঠান" : "Send"}</span>
                </Button>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
      </form>
    </Form>
  );
}
