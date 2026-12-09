"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Send } from "lucide-react";
import { Form, FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { handleActionResult } from "@/lib/form-feedback";
import { agentReplySchema, type AgentReplyInput } from "@/lib/validations/inbox";
import { sendAgentReplyAction } from "@/server/actions/inbox";

export function ReplyBox({ conversationId }: { conversationId: string }) {
  const router = useRouter();
  const form = useForm<AgentReplyInput>({ resolver: zodResolver(agentReplySchema), defaultValues: { conversationId, text: "" } });

  const onSubmit = form.handleSubmit(async (values) => {
    const result = await sendAgentReplyAction(values);
    if (handleActionResult(result, form, "Reply sent")) {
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
              <div className="flex items-end gap-2">
                <FormControl>
                  <Textarea
                    rows={2}
                    maxLength={2000}
                    className="min-h-[44px] resize-none"
                    placeholder="Reply as merchant… e.g. “Ji apu, ajkei parcel pathiye dicchi 😊” (sending pauses the AI for this chat)"
                    {...field}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void onSubmit();
                      }
                    }}
                  />
                </FormControl>
                <Button type="submit" size="icon" className="h-11 w-11 shrink-0" disabled={form.formState.isSubmitting} aria-label="Send reply">
                  {form.formState.isSubmitting ? <Loader2 className="animate-spin" /> : <Send />}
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
