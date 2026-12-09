"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, Loader2, Send, Sparkles, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface ChatMsg {
  id: string;
  role: "CUSTOMER" | "AI" | "SYSTEM";
  content: string;
}

const SAMPLE_PROMPTS_BN = [
  "দাম কত? ঢাকার ভেতরে ডেলিভারি চার্জ?",
  "ক্যাশ অন ডেলিভারি হবে?",
  "আমি একটি অর্ডার করতে চাই",
];

const SAMPLE_PROMPTS_EN = [
  "How much is it? Delivery charge inside Dhaka?",
  "Is cash on delivery available?",
  "I want to place an order",
];

function SandboxChatBody({ publicKey, workspaceName, lang = "en" }: { publicKey: string; workspaceName: string; lang?: Lang }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: "welcome",
      role: "AI",
      content: bn
        ? `স্বাগতম! আমি ${workspaceName}-এর AI অ্যাসিস্ট্যান্ট। কাস্টমার সেজে প্রোডাক্টের দাম জিজ্ঞেস করুন অথবা নাম, ফোন ও ঠিকানা দিয়ে একটি টেস্ট অর্ডার করে দেখুন।`
        : `Welcome! I'm ${workspaceName}'s AI assistant. Ask about products or provide your name, phone, and address to test booking an order.`,
    },
  ]);
  const visitorIdRef = useRef(`sandbox_${publicKey.slice(-10)}_${Date.now().toString(36)}`);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setInput("");
    setSending(true);
    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: "CUSTOMER", content: trimmed }]);

    try {
      const res = await fetch("/api/widget/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspacePublicKey: publicKey,
          visitorId: visitorIdRef.current,
          visitorName: "Test Customer",
          message: trimmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          { id: `err_${Date.now()}`, role: "SYSTEM", content: data.error ?? "AI-এর সাথে সংযোগ করা যায়নি" },
        ]);
      } else if (data.reply?.content) {
        setMessages((prev) => [
          ...prev,
          { id: data.reply.id ?? `ai_${Date.now()}`, role: "AI", content: data.reply.content },
        ]);
        if (Array.isArray(data.orderIds) && data.orderIds.length > 0) {
          setMessages((prev) => [
            ...prev,
            { id: `ord_${Date.now()}`, role: "SYSTEM", content: "টেস্ট অর্ডার কনফার্ম হয়েছে! Orders পেজে দেখতে পাবেন।" },
          ]);
          router.refresh();
        }
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `st_${Date.now()}`,
            role: "SYSTEM",
            content:
              data.status === "NO_CREDITS"
                ? "ক্রেডিট শেষ হয়ে গেছে। টেস্ট ক্রেডিট যোগ করুন।"
                : data.status === "AI_DISABLED"
                  ? "Settings থেকে AI auto-reply বন্ধ করা আছে।"
                  : data.status === "ERROR"
                    ? "AI উত্তর তৈরি করতে পারেনি (সার্ভার লগ বা API key/model চেক করুন)।"
                    : `Status: ${data.status ?? "No reply"}`,
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `net_${Date.now()}`, role: "SYSTEM", content: "নেটওয়ার্ক এরর। আবার চেষ্টা করুন।" },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div ref={scrollRef} className="scrollbar-thin flex-1 space-y-3 overflow-y-auto bg-black/20 p-4">
        {messages.map((m) =>
          m.role === "SYSTEM" ? (
            <div key={m.id} className="flex justify-center">
              <span className="rounded-full bg-white/[0.06] px-3 py-1 text-center text-xs text-muted-foreground ring-1 ring-white/10">
                {m.content}
              </span>
            </div>
          ) : (
            <div key={m.id} className={cn("flex items-end gap-2", m.role === "CUSTOMER" ? "justify-end" : "justify-start")}>
              {m.role === "AI" && (
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-indigo-300">
                  <Bot className="h-3.5 w-3.5" />
                </span>
              )}
              <div
                className={cn(
                  "max-w-[82%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm",
                  m.role === "CUSTOMER"
                    ? "rounded-br-sm bg-primary text-primary-foreground"
                    : "rounded-bl-sm bg-white/[0.07] text-slate-100 ring-1 ring-white/10",
                )}
              >
                {m.content}
              </div>
              {m.role === "CUSTOMER" && (
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-300">
                  <UserRound className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
          ),
        )}
        {sending && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> {bn ? "AI উত্তর লিখছে…" : "AI is typing…"}
          </div>
        )}
      </div>

      <div className="border-t bg-card p-3">
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {(bn ? SAMPLE_PROMPTS_BN : SAMPLE_PROMPTS_EN).map((q) => (
            <button
              key={q}
              type="button"
              disabled={sending}
              onClick={() => void sendMessage(q)}
              className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-300 transition-colors hover:bg-white/[0.09] disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="flex gap-2"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={bn ? "কাস্টমার সেজে মেসেজ লিখুন…" : "Type a test message as a customer…"}
            disabled={sending}
          />
          <Button type="submit" size="icon" disabled={sending || !input.trim()} aria-label="Send test message">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}

/** Inline "পরীক্ষা করে দেখুন / Test Your AI" card shown directly on /dashboard. */
export function SandboxChatPanel({ publicKey, workspaceName, lang = "en" }: { publicKey: string; workspaceName: string; lang?: Lang }) {
  const bn = lang === "bn";
  return (
    <Card className="flex h-[440px] flex-col overflow-hidden border-indigo-500/30">
      <CardHeader className="border-b pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400">
            <Sparkles className="h-4 w-4" />
          </span>
          <span>{bn ? "পরীক্ষা করে দেখুন" : "Test Your AI"}</span>
        </CardTitle>
        <CardDescription>
          {bn
            ? "আসল কাস্টমারদের ডিস্টার্ব না করে এখানেই আপনার AI বটের সাথে চ্যাট করে অর্ডার টেস্ট করুন।"
            : "Chat with your AI bot right here to test answers and order booking before going live."}
        </CardDescription>
      </CardHeader>
      <CardContent className="min-h-0 flex-1 p-0">
        <SandboxChatBody publicKey={publicKey} workspaceName={workspaceName} lang={lang} />
      </CardContent>
    </Card>
  );
}

/** Drawer trigger button for quick access from headers/cards. */
export function SandboxChat({
  publicKey,
  workspaceName,
  lang = "en",
  trigger,
}: {
  publicKey: string;
  workspaceName: string;
  lang?: Lang;
  trigger?: React.ReactNode;
}) {
  const bn = lang === "bn";
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {trigger ?? (
          <Button variant="outline">
            <Sparkles className="h-4 w-4 text-indigo-400" /> {bn ? "পরীক্ষা করে দেখুন" : "Test Your AI"}
          </Button>
        )}
      </SheetTrigger>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b px-5 py-4">
          <SheetTitle className="flex items-center gap-2 text-base">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400">
              <Bot className="h-4 w-4" />
            </span>
            {bn ? `পরীক্ষা করে দেখুন · ${workspaceName}` : `Test Your AI · ${workspaceName}`}
          </SheetTitle>
          <SheetDescription>
            {bn
              ? "আসল কাস্টমারদের ডিস্টার্ব না করে এখানেই আপনার AI বটের উত্তর ও অর্ডার নেওয়া পরীক্ষা করুন।"
              : "Test your AI bot's replies and order booking here without messaging real customers."}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1">
          <SandboxChatBody publicKey={publicKey} workspaceName={workspaceName} lang={lang} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
