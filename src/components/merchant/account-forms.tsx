"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { changePasswordAction, updateProfileAction } from "@/server/actions/account";
import { setLanguageAction } from "@/server/actions/lang";
import { DICTS, type Lang } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Errors = Record<string, string[] | undefined>;

function FieldError({ errors, name }: { errors: Errors; name: string }) {
  const msg = errors[name]?.[0];
  return msg ? <p className="text-xs text-rose-400">{msg}</p> : null;
}

export function ProfileForm({ lang, name, email }: { lang: Lang; name: string; email: string }) {
  const t = DICTS[lang].account;
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Errors>({});
  const router = useRouter();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await updateProfileAction({ name: fd.get("name") });
          setErrors(res.ok ? {} : (res.fieldErrors ?? {}));
          if (res.ok) {
            toast.success(res.message ?? "Saved");
            router.refresh();
          } else toast.error(res.message);
        });
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="name">{t.name}</Label>
        <Input id="name" name="name" defaultValue={name} placeholder="e.g. Rakib Hasan" aria-invalid={!!errors.name} />
        <FieldError errors={errors} name="name" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">{t.email}</Label>
        <Input id="email" value={email} disabled readOnly />
      </div>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} {t.save}
      </Button>
    </form>
  );
}

export function PasswordForm({ lang, hasPassword }: { lang: Lang; hasPassword: boolean }) {
  const t = DICTS[lang].account;
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Errors>({});
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(async () => {
          const res = await changePasswordAction({
            currentPassword: fd.get("currentPassword") ?? "",
            newPassword: fd.get("newPassword"),
            confirmPassword: fd.get("confirmPassword"),
          });
          setErrors(res.ok ? {} : (res.fieldErrors ?? {}));
          if (res.ok) {
            toast.success(res.message ?? "Saved");
            form.reset();
          } else toast.error(res.message);
        });
      }}
    >
      {!hasPassword && <p className="rounded-lg border border-sky-400/20 bg-sky-400/10 px-3 py-2 text-xs text-sky-200">{t.googleOnly}</p>}
      {hasPassword && (
        <div className="space-y-2">
          <Label htmlFor="currentPassword">{t.current}</Label>
          <Input id="currentPassword" name="currentPassword" type="password" placeholder="Enter current password" autoComplete="current-password" aria-invalid={!!errors.currentPassword} />
          <FieldError errors={errors} name="currentPassword" />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="newPassword">{t.next}</Label>
          <Input id="newPassword" name="newPassword" type="password" placeholder="Minimum 8 characters" autoComplete="new-password" aria-invalid={!!errors.newPassword} />
          <FieldError errors={errors} name="newPassword" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirmPassword">{t.confirm}</Label>
          <Input id="confirmPassword" name="confirmPassword" type="password" placeholder="Repeat new password" autoComplete="new-password" aria-invalid={!!errors.confirmPassword} />
          <FieldError errors={errors} name="confirmPassword" />
        </div>
      </div>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} {t.change}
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
              ? "border-transparent bg-gradient-to-br from-[#1a7bff]/25 to-[#8b5cff]/25 ring-1 ring-[#8b5cff]/60"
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
