"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { PasswordInput } from "@/components/auth/password-input";
import { handleActionResult } from "@/lib/form-feedback";
import { withTopLoader } from "@/components/shared/top-loader";
import { inviteRegisterSchema, registerSchema, type RegisterInput } from "@/lib/validations/auth";
import { registerAction } from "@/server/actions/auth";
import { pick, type Lang } from "@/lib/i18n";

/** `inviteEmail`: signing up from a team invite, so the email is fixed and no business is created. */
export function RegisterForm({ inviteEmail, lang }: { inviteEmail?: string; lang: Lang }) {
  const t = (en: string, bn: string) => pick(lang, en, bn);
  const router = useRouter();
  const form = useForm<RegisterInput>({
    resolver: zodResolver(inviteEmail ? inviteRegisterSchema : registerSchema),
    mode: "onChange",
    defaultValues: { name: "", businessName: "", email: inviteEmail ?? "", password: "", acceptTerms: false },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    const result = await withTopLoader(() => registerAction(values));
    if (handleActionResult(result, form) && result.ok) {
      router.push(result.data?.redirectTo ?? "/dashboard");
      router.refresh();
    }
  });

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div className={inviteEmail ? "grid gap-4" : "grid gap-4 sm:grid-cols-2"}>
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("Your name", "আপনার নাম")}</FormLabel>
                <FormControl>
                  <Input autoComplete="name" placeholder={t("e.g. Rakib Hasan", "যেমন: রাকিব হাসান")} className="h-11" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {!inviteEmail && <FormField
            control={form.control}
            name="businessName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("Business name", "ব্যবসার নাম")}</FormLabel>
                <FormControl>
                  <Input autoComplete="organization" placeholder={t("e.g. Rakib Gadget Hub", "যেমন: রাকিব গ্যাজেট হাব")} className="h-11" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />}
        </div>
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("Email", "ইমেইল")}</FormLabel>
              <FormControl>
                <Input type="email" autoComplete="email" placeholder={t("e.g. rakib@gadgethub.com.bd", "যেমন: rakib@gadgethub.com.bd")} className="h-11" readOnly={Boolean(inviteEmail)} {...field} />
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
              <FormLabel>{t("Password", "পাসওয়ার্ড")}</FormLabel>
              <FormControl>
                <PasswordInput autoComplete="new-password" placeholder={t("At least 8 characters, including a number", "কমপক্ষে ৮ অক্ষর, একটি সংখ্যাসহ")} className="h-11" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="acceptTerms"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-start gap-2.5">
                <FormControl>
                  <Checkbox
                    id="accept-terms"
                    checked={field.value}
                    onCheckedChange={(v) => field.onChange(v === true)}
                    onBlur={field.onBlur}
                    name={field.name}
                    ref={field.ref}
                    className="mt-[3px]"
                  />
                </FormControl>
                <label htmlFor="accept-terms" className="cursor-pointer text-sm leading-relaxed text-slate-300">
                  {t("I have read and accept Aialap’s", "আমি Aialap-এর")}{" "}
                  <Link href="/terms" target="_blank" className="font-medium text-primary hover:underline">
                    {t("Terms", "শর্তাবলী")}
                  </Link>{" "}
                  {t("and", "ও")}{" "}
                  <Link href="/privacy" target="_blank" className="font-medium text-primary hover:underline">
                    {t("Privacy Policy", "প্রাইভেসি পলিসি")}
                  </Link>{" "}
                  {t(".", "পড়েছি এবং মেনে নিচ্ছি।")}
                </label>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="h-11 w-full text-[15px]" disabled={form.formState.isSubmitting || !form.watch("acceptTerms")}>
          {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
          {t("Create account", "অ্যাকাউন্ট খুলুন")}
        </Button>
      </form>
    </Form>
  );
}
