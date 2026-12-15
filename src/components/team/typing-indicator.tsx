"use client";

import { useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n";

/** "Rakib is typing…" when a teammate is writing a reply in this chat (fed by HumanAlertWatcher). */
export function TypingIndicator({ conversationId, lang }: { conversationId: string; lang: Lang }) {
  const bn = lang === "bn";
  const [typers, setTypers] = useState<Record<string, { name: string; until: number }>>({});

  useEffect(() => {
    setTypers({});
    const onTyping = (e: Event) => {
      const d = (e as CustomEvent<{ conversationId: string; userId: string; name: string }>).detail;
      if (!d || d.conversationId !== conversationId) return;
      setTypers((prev) => ({ ...prev, [d.userId]: { name: d.name, until: Date.now() + 6000 } }));
    };
    window.addEventListener("oc-agent-typing", onTyping);
    const timer = window.setInterval(() => {
      setTypers((prev) => {
        const now = Date.now();
        const next = Object.fromEntries(Object.entries(prev).filter(([, v]) => v.until > now));
        return Object.keys(next).length === Object.keys(prev).length ? prev : next;
      });
    }, 1000);
    return () => {
      window.removeEventListener("oc-agent-typing", onTyping);
      window.clearInterval(timer);
    };
  }, [conversationId]);

  const names = Object.values(typers).map((t) => t.name);
  if (names.length === 0) return null;
  return (
    <p className="px-1 pb-1 text-[11px] italic text-amber-200/90" aria-live="polite">
      {bn ? `${names.join(", ")} রিপ্লাই লিখছেন…` : `${names.join(", ")} ${names.length > 1 ? "are" : "is"} typing a reply…`}
    </p>
  );
}
