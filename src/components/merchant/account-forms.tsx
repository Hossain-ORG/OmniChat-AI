"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@/lib/toast";
import { Loader2 } from "lucide-react";
import type { z } from "zod";
import { changePasswordAction, updateProfileAction } from "@/server/actions/account";
import { setLanguageAction } from "@/server/actions/lang";
import { handleActionResult, handleInvalidForm } from "@/lib/form-feedback";
import { withTopLoader } from "@/components/shared/top-loader";
import { passwordChangeSchema, profileSchema } from "@/lib/validations/account";
import { DICTS, type Lang } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/auth/password-input";
import { cn } from "@/lib/utils";

type ProfileValues = z.infer<typeof profileSchema>;
type PasswordValues = z.input<typeof passwordChangeSchema>;

export function ProfileForm({ lang, name, email }: { lang: Lang; name: string; email: string }) {
  const t = DICTS[lang].account;
  const router = useRouter();
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    mode: "onChange",
    defaultValues: { name },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await withTopLoader(() => updateProfileAction(values));
    if (handleActionResult(res, form)) {
      form.reset(values);
      router.refresh();
    }
  }, handleInvalidForm);

  return (
    <form className="space-y-4" onSubmit={onSubmit} noValidate>
      <div className="space-y-2">
        <Label htmlFor="name">{t.name}</Label>
        <Input
          id="name"
          placeholder="e.g. Rakib Hasan"
          aria-invalid={!!form.formState.errors.name}
          {...form.register("name")}
        />
        {form.formState.errors.name && <p className="text-xs text-rose-400">{form.formState.errors.name.message}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">{t.email}</Label>
        <Input id="email" value={email} disabled readOnly />
      </div>
      <Button type="submit" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting && <Loader2 className="animate-spin" />} {t.save}
      </Button>
    </form>
  );
}

export function PasswordForm({ lang, hasPassword }: { lang: Lang; hasPassword: boolean }) {
  const t = DICTS[lang].account;
  const router = useRouter();
  const form = useForm<PasswordValues>({
    resolver: zodResolver(passwordChangeSchema),
    mode: "onChange",
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await withTopLoader(() => changePasswordAction(values));
    if (handleActionResult(res, form)) {
      form.reset({ currentPassword: "", newPassword: "", confirmPassword: "" });
      router.refresh();
    }
  }, handleInvalidForm);

  return (
    <form className="space-y-4" onSubmit={onSubmit} noValidate>
      {!hasPassword && <p className="rounded-lg border border-sky-400/20 bg-sky-400/10 px-3 py-2 text-xs text-sky-200">{t.googleOnly}</p>}
      {hasPassword && (
        <div className="space-y-2">
          <Label htmlFor="currentPassword">{t.current}</Label>
          <PasswordInput
            id="currentPassword"
            placeholder="Enter current password"
            autoComplete="current-password"
            aria-invalid={!!form.formState.errors.currentPassword}
            {...form.register("currentPassword")}
          />
          {form.formState.errors.currentPassword && (
            <p className="text-xs text-rose-400">{form.formState.errors.currentPassword.message}</p>
          )}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="newPassword">{t.next}</Label>
          <PasswordInput
            id="newPassword"
            placeholder="Minimum 8 characters"
            autoComplete="new-password"
            aria-invalid={!!form.formState.errors.newPassword}
            {...form.register("newPassword", {
              onChange: () => {
                if (form.getValues("confirmPassword")) {
                  void form.trigger("confirmPassword");
                }
              },
            })}
          />
          {form.formState.errors.newPassword && (
            <p className="text-xs text-rose-400">{form.formState.errors.newPassword.message}</p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirmPassword">{t.confirm}</Label>
          <PasswordInput
            id="confirmPassword"
            placeholder="Repeat new password"
            autoComplete="new-password"
            aria-invalid={!!form.formState.errors.confirmPassword}
            {...form.register("confirmPassword")}
          />
          {form.formState.errors.confirmPassword && (
            <p className="text-xs text-rose-400">{form.formState.errors.confirmPassword.message}</p>
          )}
        </div>
      </div>
      <Button type="submit" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting && <Loader2 className="animate-spin" />} {t.change}
      </Button>
    </form>
  );
}

export function LanguagePicker({ lang }: { lang: Lang }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const options: { value: Lang; title: string; sub: string }[] = [
    { value: "bn", title: "বাংলা", sub: "Bangla" },
    { value: "en", title: "English", sub: "ইংরেজি" },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              await setLanguageAction(o.value);
              router.refresh();
            })
          }
          className={cn(
            "rounded-xl border p-4 text-left transition-all",
            lang === o.value
              ? "border-transparent bg-gradient-to-br from-[#0a7cff]/25 to-[#0b35c8]/25 ring-1 ring-[#0a7cff]/60"
              : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]",
          )}
        >
          <p className="text-lg font-semibold text-white">{o.title}</p>
          <p className="text-xs text-slate-400">{o.sub}</p>
        </button>
      ))}
    </div>
  );
}
