"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { handleActionResult } from "@/lib/form-feedback";
import { metaChannelSchema, type MetaChannelInput } from "@/lib/validations/channel";
import { connectMetaChannelAction } from "@/server/actions/channels";

const EMPTY: MetaChannelInput = { type: "MESSENGER", name: "", externalId: "", accessToken: "" };

export function MetaChannelForm() {
  const router = useRouter();
  const form = useForm<MetaChannelInput>({ resolver: zodResolver(metaChannelSchema), defaultValues: EMPTY });

  const onSubmit = form.handleSubmit(async (values) => {
    const result = await connectMetaChannelAction(values);
    if (handleActionResult(result, form)) {
      form.reset(EMPTY);
      router.refresh();
    }
  });

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="type"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Channel</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose a channel" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="MESSENGER">Facebook Messenger</SelectItem>
                    <SelectItem value="INSTAGRAM">Instagram Direct</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Display name</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. Rakib's Gadget Hub Page" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <FormField
          control={form.control}
          name="externalId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Page ID / Instagram account ID</FormLabel>
              <FormControl>
                <Input inputMode="numeric" placeholder="e.g. 104582736451928" {...field} />
              </FormControl>
              <FormDescription>Messenger: your Facebook Page ID. Instagram: the professional account ID (entry.id in webhooks).</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="accessToken"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Page access token</FormLabel>
              <FormControl>
                <Input type="password" autoComplete="off" placeholder="e.g. EAAGm0PX4ZCpsBA… (long-lived Page token)" {...field} />
              </FormControl>
              <FormDescription>Needs pages_messaging (and instagram_manage_messages for Instagram). Comment replies also need pages_manage_engagement + pages_read_user_content (instagram_manage_comments).</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
          Connect channel
        </Button>
      </form>
    </Form>
  );
}
