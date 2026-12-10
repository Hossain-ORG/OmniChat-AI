"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { InstagramIcon } from "@/components/shared/brand-icons";
import { handleActionResult, handleInvalidForm } from "@/lib/form-feedback";
import { withTopLoader } from "@/components/shared/top-loader";
import type { Lang } from "@/lib/i18n";
import { getMetaChannelSchema, type MetaChannelInput } from "@/lib/validations/channel";
import { connectMetaChannelAction } from "@/server/actions/channels";

export function ManualInstagramDialog({ lang = "en" }: { lang?: Lang }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const schema = useMemo(() => getMetaChannelSchema(lang), [lang]);
  const form = useForm<MetaChannelInput>({
    resolver: zodResolver(schema),
    mode: "onChange",
    defaultValues: {
      type: "INSTAGRAM",
      name: "",
      externalId: "",
      accessToken: "",
    },
  });

  const onSubmit = form.handleSubmit(
    async (values) => {
      const res = await withTopLoader(() => connectMetaChannelAction({ ...values, type: "INSTAGRAM" }));
      if (handleActionResult(res, form)) {
        form.reset({ type: "INSTAGRAM", name: "", externalId: "", accessToken: "" });
        setOpen(false);
        router.refresh();
      }
    },
    (errors) => handleInvalidForm(errors),
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          form.reset({ type: "INSTAGRAM", name: "", externalId: "", accessToken: "" });
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          size="lg"
          variant="outline"
          className="border-pink-500/40 bg-gradient-to-r from-[#833AB4]/20 via-[#FD1D1D]/15 to-[#FCAF45]/20 text-white hover:border-pink-400/60 hover:bg-pink-500/20"
        >
          <InstagramIcon className="h-5 w-5 text-[#ff7aa8]" />
          {bn ? "ম্যানুয়ালি Instagram কানেক্ট করুন" : "Connect Instagram Manually"}
        </Button>
      </DialogTrigger>

      <DialogContent className="flex max-h-[90vh] max-w-lg flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
          <DialogTitle className="flex items-center gap-2">
            <InstagramIcon className="h-5 w-5 text-[#ff7aa8]" />
            {bn ? "ম্যানুয়ালি Instagram কানেক্ট করুন" : "Connect Instagram Manually"}
          </DialogTitle>
          <DialogDescription>
            {bn
              ? "আপনার Instagram Business Account ID এবং Access Token দিয়ে সরাসরি কানেক্ট করুন।"
              : "Connect your Instagram Business account directly using its Account ID and Access Token."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden" noValidate>
            <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{bn ? "অ্যাকাউন্টের নাম" : "Account name"}</FormLabel>
                    <FormControl>
                      <Input placeholder={bn ? "যেমন: @nuvorashop" : "e.g. @nuvorashop"} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="externalId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{bn ? "Instagram Business Account ID" : "Instagram Business Account ID"}</FormLabel>
                    <FormControl>
                      <Input placeholder="17841400000000000" {...field} />
                    </FormControl>
                    <FormDescription>
                      {bn
                        ? "Meta Graph API Explorer বা Instagram API সেটআপ থেকে প্রাপ্ত সংখ্যাসূচক ID।"
                        : "Numeric Instagram Business / Professional Account ID from Meta Developer dashboard."}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="accessToken"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{bn ? "Access Token" : "Access Token"}</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder={bn ? "EAAB... বা IGAA... টোকেন এখানে পেস্ট করুন" : "Paste your EAAB... or IGAA... access token"}
                        className="font-mono text-xs"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>
                      {bn
                        ? "লং-লিভড Page বা Instagram Access Token (স্পেস ছাড়া) দিন।"
                        : "Long-lived Page or Instagram Access Token without spaces."}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <DialogFooter className="shrink-0 border-t border-white/[0.08] bg-card px-6 py-4">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={form.formState.isSubmitting}>
                {bn ? "বাতিল" : "Cancel"}
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {bn ? "কানেক্ট করুন" : "Connect"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
