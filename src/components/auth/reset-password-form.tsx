"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/auth/password-input";
import { handleActionResult } from "@/lib/form-feedback";
import { withTopLoader } from "@/components/shared/top-loader";
import { resetPasswordSchema, type ResetPasswordInput } from "@/lib/validations/auth";
import { resetPasswordAction } from "@/server/actions/auth";

export function ResetPasswordForm({ token }: { token: string }) {
  const [done, setDone] = useState(false);
  const form = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    mode: "onChange",
    defaultValues: { token, password: "", confirmPassword: "" },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    const result = await withTopLoader(() => resetPasswordAction(values));
    if (handleActionResult(result, form) && result.ok) setDone(true);
  });

  if (done) {
    return (
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.07] p-5 text-[14.5px] leading-relaxed text-slate-200">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
            <CheckCircle2 className="h-5 w-5" />
          </span>
          <div>
            <p className="font-semibold text-white">পাসওয়ার্ড বদলানো হয়েছে</p>
            <p className="mt-1">নিরাপত্তার জন্য সব ডিভাইস থেকে লগআউট করা হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।</p>
          </div>
        </div>
        <Button asChild className="h-11 w-full text-[15px]">
          <Link href="/login">লগইন করুন</Link>
        </Button>
      </div>
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>নতুন পাসওয়ার্ড</FormLabel>
              <FormControl>
                <PasswordInput autoComplete="new-password" autoFocus placeholder="নতুন পাসওয়ার্ড লিখুন" className="h-11" {...field} />
              </FormControl>
              <FormDescription>কমপক্ষে ৮ অক্ষর, অন্তত একটি অক্ষর আর একটি সংখ্যা।</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="confirmPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel>পাসওয়ার্ড আবার লিখুন</FormLabel>
              <FormControl>
                <PasswordInput autoComplete="new-password" placeholder="একই পাসওয়ার্ড আবার লিখুন" className="h-11" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="h-11 w-full text-[15px]" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
          পাসওয়ার্ড সেভ করুন
        </Button>
      </form>
    </Form>
  );
}
