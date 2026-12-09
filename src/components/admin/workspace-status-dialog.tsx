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
import { workspaceStatusSchema, type WorkspaceStatusInput } from "@/lib/validations/admin";
import { setWorkspaceStatusAction } from "@/server/actions/admin";

/** Suspend (with a required reason) or re-activate a workspace. */
export function WorkspaceStatusDialog({
  workspace,
  open,
  onOpenChange,
}: {
  workspace: { id: string; name: string; status: WorkspaceStatus };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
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
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{suspending ? `Suspend ${workspace.name}?` : `Re-activate ${workspace.name}?`}</DialogTitle>
          <DialogDescription>
            {suspending
              ? "AI auto-replies stop on every channel and the website widget becomes unavailable. Customer messages are still saved."
              : "AI auto-replies and the website widget resume immediately."}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{suspending ? "Reason" : "Note (optional)"}</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={3}
                      placeholder={suspending ? "e.g. Selling counterfeit products — reported by 3 customers" : "e.g. Merchant verified trade licence on 14 Dec"}
                      {...field}
                    />
                  </FormControl>
                  {suspending && <FormDescription>Shown to the merchant on their dashboard.</FormDescription>}
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" variant={suspending ? "destructive" : "success"} disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
                {suspending ? "Suspend workspace" : "Re-activate"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
