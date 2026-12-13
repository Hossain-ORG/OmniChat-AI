"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import type { WorkspaceStatus } from "@prisma/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { handleActionResult } from "@/lib/form-feedback";
import type { Lang } from "@/lib/i18n";
import { workspaceStatusSchema, type WorkspaceStatusInput } from "@/lib/validations/admin";
import { setWorkspaceStatusAction } from "@/server/actions/admin";

/** Suspend (with a required reason) or re-activate a workspace. */
export function WorkspaceStatusDialog({
  workspace,
  open,
  onOpenChange,
  lang = "en",
}: {
  workspace: { id: string; name: string; status: WorkspaceStatus };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const suspending = workspace.status === "ACTIVE";
  const defaults: WorkspaceStatusInput = { workspaceId: workspace.id, status: suspending ? "SUSPENDED" : "ACTIVE", reason: "" };
  const form = useForm<WorkspaceStatusInput>({ resolver: zodResolver(workspaceStatusSchema), defaultValues: defaults });

  const onSubmit = form.handleSubmit(async (values) => {
    const result = await setWorkspaceStatusAction(values);
    if (handleActionResult(result, form)) {
      onOpenChange(false);
      router.refresh();
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (next) form.reset(defaults);
      }}
    >
      <DialogContent className="flex max-h-[90vh] max-w-md flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
          <DialogTitle>
            {suspending
              ? bn
                ? `${workspace.name} সাসপেন্ড করবেন?`
                : `Suspend ${workspace.name}?`
              : bn
                ? `${workspace.name} আবার সক্রিয় করবেন?`
                : `Re-activate ${workspace.name}?`}
          </DialogTitle>
          <DialogDescription>
            {suspending
              ? bn
                ? "সব চ্যানেলে AI অটো-রিপ্লাই বন্ধ হবে, ওয়েবসাইট উইজেট কাজ করবে না, আর এই ওয়ার্কস্পেসের ইউজাররা লগআউট হয়ে যাবেন। আবার লগইন করতে গেলে তারা কারণসহ সাসপেন্ডের মেসেজ দেখবেন। কাস্টমারের মেসেজগুলো সংরক্ষিত থাকবে।"
                : "AI auto-replies stop on every channel, the website widget becomes unavailable, and the workspace's users are signed out. If they try to sign in they see the suspension notice with your reason. Customer messages are still saved."
              : bn
                ? "AI অটো-রিপ্লাই, ওয়েবসাইট উইজেট আর ইউজারদের লগইন সাথে সাথেই আবার চালু হবে।"
                : "AI auto-replies, the website widget and sign-in resume immediately."}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
            <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-4">
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{suspending ? (bn ? "কারণ" : "Reason") : (bn ? "নোট (ঐচ্ছিক)" : "Note (optional)")}</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={3}
                      placeholder={
                        suspending
                          ? bn
                            ? "যেমন: নকল পণ্য বিক্রি — ৩ জন কাস্টমারের অভিযোগ"
                            : "e.g. Selling counterfeit products — reported by 3 customers"
                          : bn
                            ? "যেমন: মার্চেন্ট ট্রেড লাইসেন্স যাচাই করেছেন"
                            : "e.g. Merchant verified trade licence on 14 Dec"
                      }
                      {...field}
                    />
                  </FormControl>
                  {suspending && (
                    <FormDescription>{bn ? "মার্চেন্টের ড্যাশবোর্ডে এটি দেখানো হবে।" : "Shown to the merchant on their dashboard."}</FormDescription>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />
            </div>
            <DialogFooter className="shrink-0 border-t border-white/[0.08] bg-background/95 px-6 py-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {bn ? "বাতিল" : "Cancel"}
              </Button>
              <Button type="submit" variant={suspending ? "destructive" : "success"} disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
                {suspending ? (bn ? "ওয়ার্কস্পেস সাসপেন্ড করুন" : "Suspend workspace") : (bn ? "আবার সক্রিয় করুন" : "Re-activate")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
