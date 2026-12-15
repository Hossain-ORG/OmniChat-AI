"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Lang } from "@/lib/i18n";
import { NOTIFICATION_LABELS, NOTIFICATION_TYPES, type NotificationType } from "@/lib/notification-prefs";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { updateMyNotificationsAction } from "@/server/actions/account";

/** Sound + system notification on/off for the signed-in member, per type they can receive. */
export function MyNotificationsForm({
  lang,
  types,
  muted: initialMuted,
}: {
  lang: Lang;
  types: NotificationType[];
  muted: string[];
}) {
  const bn = lang === "bn";
  const [muted, setMuted] = useState<string[]>(initialMuted);
  const [pending, setPending] = useState(false);
  const dirty = muted.slice().sort().join() !== initialMuted.slice().sort().join();

  async function save() {
    setPending(true);
    const result = await updateMyNotificationsAction({
      mutedNotifications: muted.filter((t): t is NotificationType => (NOTIFICATION_TYPES as readonly string[]).includes(t)),
    });
    setPending(false);
    if (result.ok) toast.success(result.message ?? (bn ? "সেভ হয়েছে" : "Saved"));
    else toast.error(result.message);
  }

  return (
    <div className="space-y-4">
      {types.map((type) => {
        const label = NOTIFICATION_LABELS[type];
        const isMuted = muted.includes(type);
        return (
          <div key={type} className="flex items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-medium leading-none">{bn ? label.bn : label.en}</p>
              <p className="text-[0.8rem] text-muted-foreground">{bn ? label.bnHint : label.enHint}</p>
            </div>
            <Switch
              checked={!isMuted}
              aria-label={bn ? label.bn : label.en}
              onCheckedChange={(on) => setMuted((prev) => (on ? prev.filter((t) => t !== type) : [...prev, type]))}
            />
          </div>
        );
      })}
      <div className="flex justify-end">
        <Button onClick={save} disabled={pending || !dirty}>
          {pending && <Loader2 className="animate-spin" />}
          {bn ? "সেভ করুন" : "Save"}
        </Button>
      </div>
    </div>
  );
}
