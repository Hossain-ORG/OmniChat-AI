"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import type { Lang } from "@/lib/i18n";
import { toggleChannelAction } from "@/server/actions/channels";

export function ChannelActiveSwitch({
  id,
  name,
  isActive,
  lang = "en",
}: {
  id: string;
  name: string;
  isActive: boolean;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const [checked, setChecked] = useState(isActive);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
      <Switch
        checked={checked}
        disabled={pending}
        aria-label={`Toggle ${name}`}
        onCheckedChange={(next) => {
          setChecked(next);
          startTransition(async () => {
            const res = await toggleChannelAction({ id });
            if (res.ok) toast.success(res.message);
            else {
              setChecked(!next);
              toast.error(res.message);
            }
            router.refresh();
          });
        }}
      />
      <span>{checked ? (bn ? "চালু" : "Active") : bn ? "বন্ধ" : "Paused"}</span>
    </label>
  );
}
