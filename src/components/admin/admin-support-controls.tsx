"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bot, Loader2, Send } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { sendAdminSupportReplyAction, toggleSupportAiAction } from "@/server/actions/support";
import { FormattedMessage } from "@/components/shared/formatted-message";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

export interface AdminSupportMsgItem {
  id: string;
  role: "USER" | "AI" | "ADMIN" | "SYSTEM";
  content: string;
  createdAtText: string;
}

export function AdminSupportThread({
  threadId,
  userName,
  messages,
  lang = "en",
}: {
  threadId: string;
  userName: string;
  messages: AdminSupportMsgItem[];
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [threadId, messages.length]);

  return (
    <div ref={scrollRef} className="scrollbar-thin flex-1 space-y-3 overflow-y-auto bg-[#090c15] p-4">
      {messages.map((m) => {
        if (m.role === "SYSTEM") {
          return (
            <div key={m.id} className="flex justify-center">
              <span className="rounded-full bg-white/[0.05] px-3 py-1 text-[11px] text-slate-400">
                {m.content} · {m.createdAtText}
              </span>
            </div>
          );
        }
        const isStaff = m.role === "AI" || m.role === "ADMIN";
        return (
          <div key={m.id} className={cn("flex flex-col gap-1", isStaff ? "items-end" : "items-start")}>
            <div
              className={cn(
                "max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                m.role === "ADMIN"
                  ? "rounded-br-md bg-emerald-600 text-white"
                  : m.role === "AI"
                    ? "rounded-br-md bg-gradient-to-r from-[#0a3ff0] to-[#9b1cff] text-white"
                    : "rounded-bl-md border border-white/[0.08] bg-white/[0.05] text-slate-100",
              )}
            >
              <FormattedMessage content={m.content} />
            </div>
            <span className="px-1 text-[11px] text-slate-500">
              {m.role === "ADMIN"
                ? bn
                  ? "আপনি (অ্যাডমিন)"
                  : "You (Admin)"
                : m.role === "AI"
                  ? "AI"
                  : userName}{" "}
              · {m.createdAtText}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function AdminSupportAiToggle({
  threadId,
  needsAdmin,
  lang = "en",
}: {
  threadId: string;
  needsAdmin: boolean;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs">
      <Bot className="h-3.5 w-3.5 text-[#a78bff]" />
      <span className="text-slate-300">
        {needsAdmin ? (bn ? "AI থামানো (অ্যাডমিন)" : "AI paused (Admin)") : bn ? "AI চালু" : "AI active"}
      </span>
      <Switch
        checked={!needsAdmin}
        disabled={pending}
        onCheckedChange={(checked) => {
          startTransition(async () => {
            const res = await toggleSupportAiAction({ threadId, resumeAi: checked });
            if (res.ok) {
              toast.success(res.message);
              router.refresh();
            } else {
              toast.error(res.message);
            }
          });
        }}
      />
    </div>
  );
}

export function AdminSupportReplyBox({
  threadId,
  lang = "en",
}: {
  threadId: string;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      const res = await sendAdminSupportReplyAction({ threadId, text: trimmed });
      if (res.ok) {
        setText("");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-stretch gap-2 border-t border-white/[0.08] bg-card p-3">
      <Textarea
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={bn ? "অ্যাডমিন হিসেবে উত্তর লিখুন…" : "Reply as Super Admin…"}
        className="min-h-[52px] flex-1 resize-none"
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            void handleSubmit(e);
          }
        }}
      />
      <Button type="submit" className="h-auto px-5" disabled={sending || !text.trim()}>
        {sending ? <Loader2 className="animate-spin" /> : <Send />}
        {bn ? "পাঠান" : "Send"}
      </Button>
    </form>
  );
}
