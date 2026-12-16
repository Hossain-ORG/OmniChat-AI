"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Lang } from "@/lib/i18n";
import { Button } from "@/components/ui/button";

async function postRead(api: string, id?: string): Promise<boolean> {
  const res = await fetch(api, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(id ? { id } : {}),
  }).catch(() => null);
  return Boolean(res?.ok);
}

/** Notifications page: mark every notification read. */
export function MarkAllReadButton({ api, lang, disabled }: { api: string; lang: Lang; disabled: boolean }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled || pending}
      onClick={async () => {
        setPending(true);
        const ok = await postRead(api);
        setPending(false);
        if (!ok) {
          toast.error(bn ? "আবার চেষ্টা করুন" : "Please try again");
          return;
        }
        toast.success(bn ? "সব নোটিফিকেশন পঠিত" : "All notifications marked as read");
        router.refresh();
      }}
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />}
      {bn ? "সব পঠিত" : "Mark all read"}
    </Button>
  );
}

/**
 * Notifications page row action: "Open" marks it read and goes to its page; with no page,
 * "Mark read" only marks it read.
 */
export function NotificationRowAction({
  api,
  id,
  href,
  unread,
  lang,
}: {
  api: string;
  id: string;
  href: string | null;
  unread: boolean;
  lang: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [pending, setPending] = useState(false);

  if (!href && !unread) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={pending}
      className="h-8 gap-1.5 px-2 text-xs"
      onClick={async () => {
        setPending(true);
        if (unread) await postRead(api, id);
        setPending(false);
        if (href) router.push(href);
        else router.refresh();
      }}
    >
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : href ? <ExternalLink className="h-3.5 w-3.5" /> : <CheckCheck className="h-3.5 w-3.5" />}
      {href ? (bn ? "খুলুন" : "Open") : bn ? "পঠিত করুন" : "Mark read"}
    </Button>
  );
}
