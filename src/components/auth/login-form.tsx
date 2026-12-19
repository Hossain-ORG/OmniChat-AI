"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/auth/password-input";
import { handleActionResult } from "@/lib/form-feedback";
import { doneTopLoader, withTopLoader } from "@/components/shared/top-loader";
import { loginSchemaBn, type LoginInput } from "@/lib/validations/auth";
import { loginAction } from "@/server/actions/auth";
import { pick, type Lang } from "@/lib/i18n";

export function LoginForm({ lang }: { lang: Lang }) {
  const t = (en: string, bn: string) => pick(lang, en, bn);
  const router = useRouter();
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchemaBn), mode: "onChange", defaultValues: { email: "", password: "" } });

  const onSubmit = form.handleSubmit(async (values) => {
    const result = await withTopLoader(() => loginAction(values));
    if (result.ok && result.data?.suspended) {
      // No toast: the login page opens the "suspended" dialog with the reason and contacts.
      doneTopLoader();
      form.resetField("password");
      router.replace(result.data.redirectTo);
      router.refresh();
      return;
    }
    if (handleActionResult(result, form) && result.ok) {
      router.push(result.data?.redirectTo ?? "/dashboard");
      router.refresh();
    }
  });

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("Email", "ইমেইল")}</FormLabel>
              <FormControl>
                <Input type="email" autoComplete="email" placeholder={t("e.g. rakib@gadgethub.com.bd", "যেমন: rakib@gadgethub.com.bd")} className="h-11" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center justify-between">
                <FormLabel>{t("Password", "পাসওয়ার্ড")}</FormLabel>
                <Link href="/forgot-password" className="text-[13px] font-medium text-primary hover:underline">
                  {t("Forgot password?", "পাসওয়ার্ড ভুলে গেছেন?")}
                </Link>
              </div>
              <FormControl>
                <PasswordInput autoComplete="current-password" placeholder={t("Enter your password", "আপনার পাসওয়ার্ড লিখুন")} className="h-11" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="h-11 w-full text-[15px]" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
          {t("Log in", "লগইন করুন")}
        </Button>
      </form>
    </Form>
  );
}
