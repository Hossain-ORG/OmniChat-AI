"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { withTopLoader } from "@/components/shared/top-loader";
import { confirmEmailAction } from "@/server/actions/auth";
import { pick, type Lang } from "@/lib/i18n";

export function ConfirmEmailButton({ token, lang }: { token: string; lang: Lang }) {
  const t = (en: string, bn: string) => pick(lang, en, bn);
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    const result = await withTopLoader(() => confirmEmailAction({ token }));
    if (result.ok) {
      toast.success(result.message ?? t("Email confirmed", "ইমেইল কনফার্ম হয়েছে"));
      router.push(result.data?.redirectTo ?? "/dashboard");
      router.refresh();
    } else {
      setBusy(false);
      toast.error(result.message);
      router.refresh();
    }
  };

  return (
    <Button type="button" className="h-11 w-full text-[15px]" disabled={busy} onClick={confirm}>
      {busy ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
      {t("Confirm email", "ইমেইল কনফার্ম করুন")}
    </Button>
  );
}
