"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { localDigits, type Lang } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { setModeratorLimitAction } from "@/server/actions/admin";
import { NumberInput } from "@/components/shared/number-input";
import { Loader2 } from "lucide-react";

/** Super-admin: per-workspace moderator cap. Empty = default. */
export function ModeratorLimitForm({
  workspaceId,
  current,
  used,
  planDefault,
  lang,
}: {
  workspaceId: string;
  current: number | null;
  used: number;
  /** The free plan limit from Settings: what an empty box means. */
  planDefault: number;
  lang: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [value, setValue] = useState<number>(current ?? Number.NaN);
  const [pending, setPending] = useState(false);

  async function save(next: number | null) {
    setPending(true);
    const result = await setModeratorLimitAction({ workspaceId, maxModerators: next });
    setPending(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(result.message ?? (bn ? "সংরক্ষিত" : "Saved"));
    setValue(next ?? Number.NaN);
    router.refresh();
  }

  const parsed = Number.isNaN(value) ? null : value;
  const invalid = parsed !== null && (parsed < 0 || parsed > 100);

  return (
    <div className="space-y-2 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-3">
      <p className="text-sm font-medium">{bn ? "মডারেটর সীমা" : "Moderator limit"}</p>
      <p className="text-xs text-muted-foreground">
        {bn
          ? `এখন ব্যবহৃত ${localDigits(used, lang)}টি সিট (পেন্ডিং ইনভাইটসহ)। খালি রাখলে ফ্রি প্ল্যানের সীমা (${localDigits(planDefault, lang)} জন, সেটিংস থেকে)।`
          : `${used} seats in use (pending invites included). Leave empty for the free plan limit (${planDefault}, from Settings).`}
      </p>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!invalid) void save(parsed);
        }}
      >
        <NumberInput
          value={value}
          placeholder={localDigits(planDefault, lang)}
          onChange={setValue}
          className="w-24"
          aria-label={bn ? "মডারেটর সীমা" : "Moderator limit"}
          aria-invalid={invalid}
        />
        <Button type="submit" size="sm" disabled={pending || invalid}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" />}
          {bn ? "সেভ করুন" : "Save"}
        </Button>
        {current !== null && (
          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => void save(null)}>
            {bn ? "প্ল্যানের সীমায় ফেরান" : "Use plan limit"}
          </Button>
        )}
      </form>
    </div>
  );
}
