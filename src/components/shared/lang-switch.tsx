"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { setLanguageAction } from "@/server/actions/lang";

/** EN | বাং switch for public pages: saves the `lang` cookie (shared with the dashboard) and re-renders the page. */
export function LangSwitch({ lang, className }: { lang: Lang; className?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const choose = (next: Lang) => {
    if (next === lang) return;
    startTransition(async () => {
      await setLanguageAction(next);
      router.refresh();
    });
  };
  return (
    <div
      role="group"
      aria-label={lang === "en" ? "Language" : "ভাষা"}
      className={cn("flex rounded-full border border-white/10 bg-white/[0.04] p-0.5 text-xs font-semibold", pending && "opacity-60", className)}
    >
      {(
        [
          ["en", "EN"],
          ["bn", "বাং"],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          lang={value}
          disabled={pending}
          aria-pressed={lang === value}
          onClick={() => choose(value)}
          className={cn(
            "rounded-full px-2.5 py-1.5 transition-colors",
            lang === value ? "bg-white/[0.12] text-white" : "text-slate-400 hover:text-white",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
