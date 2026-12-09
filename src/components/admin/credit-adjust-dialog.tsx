"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Minus, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NumberInput } from "@/components/shared/number-input";
import { handleActionResult } from "@/lib/form-feedback";
import { formatNumber } from "@/lib/utils";
import { creditAdjustmentSchema, type CreditAdjustmentInput } from "@/lib/validations/admin";
import { adjustCreditsAction } from "@/server/actions/admin";

export interface CreditTarget {
  id: string;
  name: string;
  freeCredits: number;
  paidCredits: number;
}

export function CreditAdjustDialog({
  workspace,
  open,
  onOpenChange,
  defaultDirection = "GRANT",
}: {
  workspace: CreditTarget;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDirection?: "GRANT" | "DEDUCT";
}) {
  const router = useRouter();
  const defaults: CreditAdjustmentInput = { workspaceId: workspace.id, direction: defaultDirection, bucket: "PAID", amount: Number.NaN, reason: "" };
  const form = useForm<CreditAdjustmentInput>({ resolver: zodResolver(creditAdjustmentSchema), defaultValues: defaults });
  const direction = form.watch("direction");

  const onSubmit = form.handleSubmit(async (values) => {
    const result = await adjustCreditsAction(values);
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
          <DialogTitle>Adjust credits</DialogTitle>
          <DialogDescription>
            {workspace.name} · balance {formatNumber(workspace.freeCredits + workspace.paidCredits)} ({formatNumber(workspace.freeCredits)} free,{" "}
            {formatNumber(workspace.paidCredits)} paid)
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
            <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-4">
            <FormField
              control={form.control}
              name="direction"
              render={({ field }) => (
                <FormItem>
                  <Tabs value={field.value} onValueChange={(v) => field.onChange(v as "GRANT" | "DEDUCT")}>
                    <TabsList className="grid w-full grid-cols-2">
                      <TabsTrigger value="GRANT">
                        <Plus /> Grant
                      </TabsTrigger>
                      <TabsTrigger value="DEDUCT">
                        <Minus /> Deduct
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                </FormItem>
              )}
            />
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Credits</FormLabel>
                    <FormControl>
                      <NumberInput min={1} placeholder="e.g. 500" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="bucket"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bucket</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Choose bucket" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="PAID">Paid credits</SelectItem>
                        <SelectItem value="FREE">Free credits</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reason (audit log)</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={2}
                      placeholder={direction === "GRANT" ? "e.g. bKash payment TrxID 9KJ7HD2LQ1 — 1,000 credit package" : "e.g. Reversal of duplicate top-up on 12 Dec"}
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>Stored with your name in the credit audit log.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            </div>
            <DialogFooter className="shrink-0 border-t border-white/[0.08] bg-background/95 px-6 py-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" variant={direction === "DEDUCT" ? "destructive" : "default"} disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
                {direction === "GRANT" ? "Grant credits" : "Deduct credits"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
