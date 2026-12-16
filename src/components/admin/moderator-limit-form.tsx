"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { localDigits, type Lang } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setModeratorLimitAction } from "@/server/actions/admin";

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
  const [value, setValue] = useState(current === null ? "" : String(current));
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
    setValue(next === null ? "" : String(next));
    router.refresh();
  }

  const trimmed = value.trim();
  const parsed = trimmed === "" ? null : Number(trimmed);
  const invalid = parsed !== null && (!Number.isInteger(parsed) || parsed < 0 || parsed > 100);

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
        <Input
          type="number"
          inputMode="numeric"
          min={0}
          max={100}
          value={value}
          placeholder={String(planDefault)}
          onChange={(e) => setValue(e.target.value)}
          className="w-24"
          aria-label={bn ? "মডারেটর সীমা" : "Moderator limit"}
          aria-invalid={invalid}
        />
        <Button type="submit" size="sm" disabled={pending || invalid}>
          {bn ? "সংরক্ষণ" : "Save"}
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
