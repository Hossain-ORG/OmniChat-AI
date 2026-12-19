"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpenCheck, Bot, Check, Loader2, Pencil, PencilLine, Send, Sparkles, Trash2, UserRound, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { localDigits, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { LinkifiedText, SandboxReplyExtras, pickSandboxExtras, type SandboxExtras } from "@/components/merchant/sandbox-chat-extras";
import {
  addAiTrainingRuleAction,
  deleteAiTrainingRuleAction,
  getOwnerStyleExamplesAction,
  listAiTrainingRulesAction,
  updateAiTrainingRuleAction,
  type TrainingRuleView,
} from "@/server/actions/ai-training";

type BusinessType = "PRODUCT_STORE" | "SERVICE_BUSINESS" | "BOTH" | "CONTENT_CREATOR";

interface ChatMsg {
  id: string;
  role: "CUSTOMER" | "AI" | "SYSTEM";
  content: string;
  createdAt?: string;
  promptBefore?: string;
  extras?: SandboxExtras;
}

const SANDBOX_PAGE_SIZE = 15;
/** Each taught rule is one short correction (same cap as the server). */
const RULE_MAX = 300;

function getSamplePrompts(businessType: BusinessType, bn: boolean): string[] {
  if (businessType === "CONTENT_CREATOR") {
    return bn
      ? ["আপনার পেজ সম্পর্কে বলুন", "রিসোর্স বা লিংক কীভাবে পাবো?", "নতুন কনটেন্টের আপডেট কী?"]
      : ["Tell me about your page", "How do I get the resource link?", "What's your latest post about?"];
  }
  if (businessType === "SERVICE_BUSINESS") {
    return bn
      ? ["কী কী সার্ভিস আছে?", "সার্ভিস ফি কত?", "আমি একটি সার্ভিস বুক করতে চাই"]
      : ["What services do you offer?", "What are the service fees?", "I want to book a service"];
  }
  if (businessType === "BOTH") {
    return bn
      ? ["কী কী পণ্য ও সার্ভিস আছে?", "ডেলিভারি চার্জ কত?", "আমি একটি সার্ভিস বুক করতে চাই"]
      : ["What products & services do you offer?", "Delivery charge inside Dhaka?", "I want to book a service"];
  }
  return bn
    ? ["দাম কত? ঢাকার ভেতরে ডেলিভারি চার্জ?", "ক্যাশ অন ডেলিভারি হবে?", "আমি একটি অর্ডার করতে চাই"]
    : ["How much is it? Delivery charge inside Dhaka?", "Is cash on delivery available?", "I want to place an order"];
}

function getWelcomeText(businessType: BusinessType, workspaceName: string, bn: boolean): string {
  if (businessType === "CONTENT_CREATOR") {
    return bn
      ? `স্বাগতম! আমি ${workspaceName}-এর AI অ্যাসিস্ট্যান্ট। ফলোয়ার সেজে পেজ বা রিসোর্স সম্পর্কে প্রশ্ন করে উত্তর পরীক্ষা করুন — কোনো ভুল পেলে নিচে "শেখান" চাপুন।`
      : `Welcome! I'm ${workspaceName}'s AI assistant. Ask questions as a follower to test replies — click "Teach AI" on any reply to refine it.`;
  }
  if (businessType === "SERVICE_BUSINESS") {
    return bn
      ? `স্বাগতম! আমি ${workspaceName}-এর AI অ্যাসিস্ট্যান্ট। কাস্টমার সেজে সার্ভিসের ফি জিজ্ঞেস করুন অথবা নাম ও ফোন দিয়ে টেস্ট বুকিং করে দেখুন।`
      : `Welcome! I'm ${workspaceName}'s AI assistant. Ask about services or provide your name and phone to test booking.`;
  }
  return bn
    ? `স্বাগতম! আমি ${workspaceName}-এর AI অ্যাসিস্ট্যান্ট। কাস্টমার সেজে প্রশ্ন করুন অথবা নাম, ফোন ও ঠিকানা দিয়ে একটি টেস্ট অর্ডার/বুকিং করে দেখুন।`
    : `Welcome! I'm ${workspaceName}'s AI assistant. Ask about products or provide your name, phone, and address to test booking an order.`;
}

function SandboxChatBody({
  publicKey,
  workspaceName,
  businessType = "PRODUCT_STORE",
  lang = "en",
}: {
  publicKey: string;
  workspaceName: string;
  businessType?: BusinessType;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: "welcome",
      role: "AI",
      content: getWelcomeText(businessType, workspaceName, bn),
    },
  ]);

  // Teaching: a rule written while correcting one reply, and the list of everything taught so far.
  const [trainTarget, setTrainTarget] = useState<{ wrongReply: string; question?: string } | null>(null);
  const [newRule, setNewRule] = useState("");
  const [savingTrain, setSavingTrain] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rules, setRules] = useState<TrainingRuleView[] | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [busyRuleId, setBusyRuleId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TrainingRuleView | null>(null);
  const [styleExamples, setStyleExamples] = useState<Array<{ customer: string; owner: string }> | null>(null);
  const [loadingStyle, setLoadingStyle] = useState(false);

  async function loadStyleExamples() {
    if (styleExamples || loadingStyle) return;
    setLoadingStyle(true);
    try {
      const res = await getOwnerStyleExamplesAction();
      setStyleExamples(res.ok && res.data ? res.data.examples : []);
    } finally {
      setLoadingStyle(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    void listAiTrainingRulesAction().then((res) => {
      if (!cancelled) setRules(res.ok && res.data ? res.data.rules : []);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const visitorIdRef = useRef(`sandbox_${publicKey.slice(-12)}`);
  const scrollRef = useRef<HTMLDivElement>(null);
  const skipNextAutoScrollRef = useRef(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadHistory() {
      try {
        const res = await fetch(
          `/api/widget/chat?key=${encodeURIComponent(publicKey)}&visitorId=${encodeURIComponent(visitorIdRef.current)}&limit=${SANDBOX_PAGE_SIZE}`,
          { cache: "no-store" },
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          hasMore?: boolean;
          messages?: Array<{ id: string; role: "CUSTOMER" | "AI" | "AGENT"; content: string; createdAt: string } & SandboxExtras>;
        };
        if (active && Array.isArray(data.messages) && data.messages.length > 0) {
          const loaded: ChatMsg[] = data.messages.map((m) => ({
            id: m.id,
            role: m.role === "CUSTOMER" ? "CUSTOMER" : "AI",
            content: m.content,
            createdAt: m.createdAt,
            extras: pickSandboxExtras(m),
          }));
          setHasMore(Boolean(data.hasMore));
          setMessages([
            ...(!data.hasMore
              ? [
                  {
                    id: "welcome",
                    role: "AI" as const,
                    content: getWelcomeText(businessType, workspaceName, bn),
                  },
                ]
              : []),
            ...loaded,
          ]);
        }
      } finally {
        if (active) setLoadingHistory(false);
      }
    }
    void loadHistory();
    return () => {
      active = false;
    };
  }, [publicKey, businessType, workspaceName, bn]);

  async function loadOlderMessages() {
    if (loadingOlder || !hasMore) return;
    const oldest = messages.find((m) => m.createdAt);
    if (!oldest?.createdAt) return;
    const el = scrollRef.current;
    const prevHeight = el?.scrollHeight ?? 0;

    setLoadingOlder(true);
    try {
      const res = await fetch(
        `/api/widget/chat?key=${encodeURIComponent(publicKey)}&visitorId=${encodeURIComponent(visitorIdRef.current)}&limit=${SANDBOX_PAGE_SIZE}&before=${encodeURIComponent(oldest.createdAt)}`,
        { cache: "no-store" },
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        hasMore?: boolean;
        messages?: Array<{ id: string; role: "CUSTOMER" | "AI" | "AGENT"; content: string; createdAt: string } & SandboxExtras>;
      };
      const older: ChatMsg[] = (data.messages ?? []).map((m) => ({
        id: m.id,
        role: m.role === "CUSTOMER" ? "CUSTOMER" : "AI",
        content: m.content,
        createdAt: m.createdAt,
        extras: pickSandboxExtras(m),
      }));
      skipNextAutoScrollRef.current = true;
      setHasMore(Boolean(data.hasMore));
      if (older.length > 0) {
        setMessages((prev) => [
          ...(!data.hasMore && !prev.some((p) => p.id === "welcome")
            ? [{ id: "welcome", role: "AI" as const, content: getWelcomeText(businessType, workspaceName, bn) }]
            : []),
          ...older,
          ...prev,
        ]);
        requestAnimationFrame(() => {
          if (el) {
            el.scrollTop = el.scrollHeight - prevHeight;
          }
        });
      }
    } finally {
      setLoadingOlder(false);
    }
  }

  useEffect(() => {
    if (skipNextAutoScrollRef.current) {
      skipNextAutoScrollRef.current = false;
      return;
    }
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending, rulesOpen, trainTarget, loadingHistory]);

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
          { id: `err_${Date.now()}`, role: "SYSTEM", content: data.error ?? (bn ? "AI-এর সাথে সংযোগ করা যায়নি" : "Couldn’t reach the AI") },
        ]);
      } else if (data.reply?.content) {
        setMessages((prev) => [
          ...prev,
          {
            id: data.reply.id ?? `ai_${Date.now()}`,
            role: "AI",
            content: data.reply.content,
            promptBefore: trimmed,
            extras: pickSandboxExtras(data.reply),
          },
        ]);
        if (Array.isArray(data.orderIds) && data.orderIds.length > 0) {
          setMessages((prev) => [
            ...prev,
            { id: `ord_${Date.now()}`, role: "SYSTEM", content: bn ? "টেস্ট অর্ডার কনফার্ম হয়েছে! Orders পেজে দেখতে পাবেন।" : "Test order confirmed! You’ll find it on the Orders page." },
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
                ? bn
                  ? "ক্রেডিট শেষ হয়ে গেছে। টেস্ট ক্রেডিট যোগ করুন।"
                  : "You’re out of credits. Add test credits."
                : data.status === "OFF_HOURS"
                  ? bn
                    ? "এখন ব্যবসার সময়ের বাইরে, তাই AI উত্তর দেয়নি (Settings → ব্যবসার সময়)।"
                    : "It's outside business hours, so the AI didn't reply (Settings → Business hours)."
                  : data.status === "DAILY_LIMIT"
                    ? bn
                      ? "আজকের ক্রেডিট সীমা শেষ, রাত ১২টার পর AI আবার উত্তর দেবে।"
                      : "Today's credit limit is used up; the AI replies again after midnight."
                : data.status === "AI_DISABLED"
                  ? bn
                    ? "Settings থেকে AI auto-reply বন্ধ করা আছে।"
                    : "AI auto-reply is turned off in Settings."
                  : data.status === "ERROR"
                    ? bn
                      ? "AI উত্তর তৈরি করতে পারেনি (সার্ভার লগ বা API key/model চেক করুন)।"
                      : "The AI couldn’t write a reply (check the server log or the API key/model)."
                    : `Status: ${data.status ?? "No reply"}`,
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `net_${Date.now()}`, role: "SYSTEM", content: bn ? "নেটওয়ার্ক এরর। আবার চেষ্টা করুন।" : "Network error. Please try again." },
      ]);
    } finally {
      setSending(false);
    }
  }

  async function handleSaveNewRule() {
    const rule = newRule.trim();
    if (rule.length < 3) {
      toast.error(bn ? "কমপক্ষে ৩ অক্ষরের একটি নির্দেশনা লিখুন" : "Write at least 3 characters");
      return;
    }
    setSavingTrain(true);
    try {
      const res = await addAiTrainingRuleAction({ rule, customerQuestion: trainTarget?.question?.slice(0, 300) });
      if (!res.ok || !res.data) {
        toast.error(res.message);
        return;
      }
      const created = res.data.rule;
      setRules((prev) => [created, ...(prev ?? [])]);
      toast.success(res.message);
      setNewRule("");
      setTrainTarget(null);
      setMessages((prev) => [
        ...prev,
        {
          id: `trn_${Date.now()}`,
          role: "SYSTEM",
          content: bn
            ? "নতুন নির্দেশনা সেভ হয়েছে! এখন আবার মেসেজ পাঠিয়ে পরীক্ষা করে দেখুন।"
            : "Training rule saved! Send a message below to test the updated AI.",
        },
      ]);
    } finally {
      setSavingTrain(false);
    }
  }

  async function handleUpdateRule(id: string) {
    const rule = editText.trim();
    if (rule.length < 3) {
      toast.error(bn ? "কমপক্ষে ৩ অক্ষরের একটি নির্দেশনা লিখুন" : "Write at least 3 characters");
      return;
    }
    setBusyRuleId(id);
    try {
      const res = await updateAiTrainingRuleAction({ id, rule });
      if (!res.ok || !res.data) {
        toast.error(res.message);
        return;
      }
      const updated = res.data.rule;
      setRules((prev) => (prev ?? []).map((r) => (r.id === id ? updated : r)));
      setEditingId(null);
      toast.success(res.message);
    } finally {
      setBusyRuleId(null);
    }
  }

  async function handleDeleteRule(id: string) {
    setBusyRuleId(id);
    try {
      const res = await deleteAiTrainingRuleAction({ id });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setRules((prev) => (prev ?? []).filter((r) => r.id !== id));
      if (editingId === id) setEditingId(null);
      setDeleteTarget(null);
      toast.success(res.message);
    } finally {
      setBusyRuleId(null);
    }
  }

  const samplePrompts = getSamplePrompts(businessType, bn);
  // Quick-reply buttons only under the latest message, and only when that message is the AI's.
  const lastMsg = messages[messages.length - 1];
  const lastAiId = lastMsg?.role === "AI" ? lastMsg.id : null;

  return (
    <div className="flex h-full flex-col">
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={bn ? "এই নিয়মটি মুছে ফেলবেন?" : "Delete this rule?"}
        description={
          deleteTarget && (
            <>
              <span className="mb-2 block">
                {bn ? "মুছে ফেললে AI আর এই নিয়ম মানবে না।" : "The AI will stop following this rule."}
              </span>
              <span className="line-clamp-3 block rounded-md bg-white/[0.04] px-2.5 py-1.5 text-xs text-slate-300">{deleteTarget.rule}</span>
            </>
          )
        }
        cancelLabel={bn ? "বাতিল" : "Cancel"}
        confirmLabel={bn ? "মুছে ফেলুন" : "Delete"}
        destructive
        pending={deleteTarget !== null && busyRuleId === deleteTarget.id}
        onConfirm={() => deleteTarget && void handleDeleteRule(deleteTarget.id)}
      />
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] bg-white/[0.02] px-3 py-2">
        <span className="text-[11px] text-muted-foreground">
          {bn ? "উত্তরের নিচে \"ভুল হয়েছে\" চেপে AI-কে শেখান" : "Tap \"Fix\" under a reply to teach the AI"}
        </span>
        <Button
          type="button"
          size="sm"
          variant={rulesOpen ? "secondary" : "outline"}
          className="h-7 gap-1.5 px-2.5 text-xs"
          onClick={() => setRulesOpen((o) => !o)}
        >
          <BookOpenCheck className="h-3.5 w-3.5 text-indigo-400" />
          {bn ? "শেখানো নিয়ম" : "Taught rules"}
          {rules !== null && (
            <span className="rounded-full bg-indigo-500/20 px-1.5 text-[10px] tabular-nums text-indigo-200">
              {bn ? localDigits(rules.length, "bn") : rules.length}
            </span>
          )}
        </Button>
      </div>

      {trainTarget && (
        <div className="space-y-2.5 border-b border-indigo-500/25 bg-indigo-500/[0.07] p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-white">{bn ? "ভুল উত্তর ঠিক করুন / AI-কে শেখান" : "Fix reply / Teach AI"}</p>
            <button type="button" onClick={() => setTrainTarget(null)} className="text-slate-400 hover:text-white" aria-label={bn ? "বন্ধ করুন" : "Close"}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-[11px] text-slate-300">
            {trainTarget.question && (
              <p className="truncate text-indigo-300">
                {bn ? "প্রশ্ন:" : "Asked:"} {trainTarget.question}
              </p>
            )}
            <p className="line-clamp-2 text-slate-400">
              {bn ? "AI বলেছে:" : "AI said:"} {trainTarget.wrongReply}
            </p>
          </div>
          <Textarea
            rows={2}
            markdown={false}
            maxLength={RULE_MAX}
            value={newRule}
            onChange={(e) => setNewRule(e.target.value)}
            placeholder={
              bn
                ? "AI-এর কী বলা উচিত ছিল? যেমন: দাম জানতে চাইলে আগে প্যাকেজ দেখাবে, অথবা 'ভাইয়া' না বলে 'স্যার' বলবে…"
                : "What should the AI have said? e.g. Share the package breakdown first, or never mention discounts…"
            }
            className="text-xs"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" className="h-7 px-3 text-xs" onClick={() => setTrainTarget(null)}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button type="button" size="sm" className="h-7 px-3 text-xs" onClick={handleSaveNewRule} disabled={savingTrain}>
              {savingTrain && <Loader2 className="h-3 w-3 animate-spin" />}
              {bn ? "শেখান ও সেভ করুন" : "Save & Train"}
            </Button>
          </div>
        </div>
      )}

      {rulesOpen && (
        <div className="scrollbar-thin max-h-[58vh] space-y-2.5 overflow-y-auto border-b border-indigo-500/25 bg-indigo-500/[0.07] p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-white">{bn ? "AI-কে যা শেখানো হয়েছে" : "What the AI has been taught"}</p>
            <button type="button" onClick={() => setRulesOpen(false)} className="text-slate-400 hover:text-white" aria-label={bn ? "বন্ধ করুন" : "Close"}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {rules === null ? (
            <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Loader2 className="h-3 w-3 animate-spin" /> {bn ? "লোড হচ্ছে…" : "Loading…"}
            </p>
          ) : rules.length === 0 ? (
            <p className="rounded-lg border border-dashed border-white/10 px-2.5 py-3 text-center text-[11px] text-slate-400">
              {bn
                ? "এখনো কিছু শেখানো হয়নি। কোনো উত্তরের নিচে \"ভুল হয়েছে / AI-কে শেখান\" চাপুন।"
                : "Nothing taught yet. Tap \"Fix / Teach AI\" under any reply."}
            </p>
          ) : (
            <ul className="space-y-2">
              {rules.map((r) => (
                <li key={r.id} className="rounded-lg border border-white/10 bg-black/25 px-2.5 py-2 text-[11px]">
                  {r.question && (
                    <p className="mb-1 truncate text-indigo-300" title={r.question}>
                      {bn ? "প্রশ্ন:" : "Asked:"} {r.question}
                    </p>
                  )}
                  {editingId === r.id ? (
                    <div className="space-y-1.5">
                      <Textarea
                        rows={2}
                        markdown={false}
                        maxLength={RULE_MAX}
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        className="text-xs"
                        autoFocus
                      />
                      <div className="flex justify-end gap-1.5">
                        <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-[11px]" onClick={() => setEditingId(null)}>
                          {bn ? "বাতিল" : "Cancel"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          className="h-6 px-2 text-[11px]"
                          disabled={busyRuleId === r.id}
                          onClick={() => void handleUpdateRule(r.id)}
                        >
                          {busyRuleId === r.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                          {bn ? "সেভ" : "Save"}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-slate-200">{r.rule}</p>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(r.id);
                            setEditText(r.rule);
                          }}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white"
                          aria-label={bn ? "এডিট" : "Edit"}
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={busyRuleId === r.id}
                          onClick={() => setDeleteTarget(r)}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                          aria-label={bn ? "মুছুন" : "Delete"}
                        >
                          {busyRuleId === r.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          <details
            className="group rounded-lg border border-white/10 bg-black/20"
            onToggle={(e) => {
              if ((e.currentTarget as HTMLDetailsElement).open) void loadStyleExamples();
            }}
          >
            <summary className="cursor-pointer list-none px-2.5 py-2 text-[11px] font-semibold text-indigo-200">
              {bn ? "চ্যাট থেকে শেখা উত্তরের ধরন ▾" : "Reply style learned from your chats ▾"}
            </summary>
            <div className="space-y-2 border-t border-white/10 px-2.5 py-2 text-[11px] leading-relaxed">
              <p className="text-slate-400">
                {bn
                  ? "আপনি বা আপনার টিম inbox, Facebook বা Instagram থেকে কাস্টমারকে যেভাবে উত্তর দেন, AI সেই ভাষা ও ধরন অনুসরণ করে। দাম বা অফার এখান থেকে নেয় না, সেগুলো সবসময় প্রোডাক্ট লিস্ট ও উপরের নিয়ম থেকে নেয়। নিয়ম আর উদাহরণ না মিললে নিয়মই মানা হয়।"
                  : "The AI follows the wording and tone you or your team use when replying from the inbox, Facebook or Instagram. Prices and offers never come from here; the catalog and the rules above always win."}
              </p>
              {loadingStyle ? (
                <p className="flex items-center gap-1.5 text-slate-400">
                  <Loader2 className="h-3 w-3 animate-spin" /> {bn ? "লোড হচ্ছে…" : "Loading…"}
                </p>
              ) : styleExamples && styleExamples.length === 0 ? (
                <p className="text-amber-200/90">
                  {bn
                    ? "এখনো যথেষ্ট উত্তর নেই। কাস্টমারদের অন্তত ৩টি উত্তর নিজে দিলে AI আপনার ধরন শিখতে শুরু করবে।"
                    : "Not enough replies yet. Reply to customers yourself at least 3 times and the AI starts learning your style."}
                </p>
              ) : (
                styleExamples?.map((ex, i) => (
                  <div key={i} className="rounded-md bg-white/[0.04] px-2 py-1.5">
                    <p className="text-slate-400">
                      {bn ? "কাস্টমার:" : "Customer:"} {ex.customer}
                    </p>
                    <p className="text-slate-200">
                      {bn ? "আপনি:" : "You:"} {ex.owner}
                    </p>
                  </div>
                ))
              )}
            </div>
          </details>
        </div>
      )}

      <div
        ref={scrollRef}
        onScroll={(e) => {
          if (e.currentTarget.scrollTop <= 36 && hasMore && !loadingOlder && !loadingHistory) {
            void loadOlderMessages();
          }
        }}
        className="scrollbar-thin flex-1 space-y-3 overflow-y-auto bg-black/20 p-4"
      >
        {loadingOlder && (
          <div className="flex items-center justify-center gap-2 py-1 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
            {bn ? "আগের মেসেজ লোড হচ্ছে…" : "Loading older messages…"}
          </div>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={cn(
              "flex items-start gap-2.5",
              m.role === "CUSTOMER" && "flex-row-reverse",
              m.role === "SYSTEM" && "justify-center",
            )}
          >
            {m.role === "SYSTEM" ? (
              <span className="rounded-full bg-white/[0.06] px-3 py-1 text-[11px] text-slate-300">{m.content}</span>
            ) : (
              <>
                <span
                  className={cn(
                    "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs",
                    m.role === "AI" ? "bg-indigo-500/20 text-indigo-300" : "bg-white/10 text-slate-200",
                  )}
                >
                  {m.role === "AI" ? <Bot className="h-3.5 w-3.5" /> : <UserRound className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0 max-w-[80%] space-y-1">
                  <div
                    className={cn(
                      "rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]",
                      m.role === "AI" ? "bg-white/[0.06] text-slate-100" : "bg-primary text-primary-foreground",
                    )}
                  >
                    <LinkifiedText text={m.content} />
                  </div>
                  {m.extras && (
                    <SandboxReplyExtras
                      extras={m.extras}
                      onSend={(t) => void sendMessage(t)}
                      showQuickReplies={m.id === lastAiId}
                      disabled={sending}
                    />
                  )}
                  {m.role === "AI" && m.id !== "welcome" && (
                    <button
                      type="button"
                      onClick={() => {
                        setTrainTarget({ wrongReply: m.content, question: m.promptBefore });
                        setNewRule("");
                      }}
                      className="inline-flex items-center gap-1 px-1 text-[11px] text-indigo-300/90 hover:text-indigo-200 hover:underline"
                    >
                      <PencilLine className="h-3 w-3" />
                      {bn ? "ভুল হয়েছে / AI-কে শেখান" : "Fix / Teach AI"}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        ))}
        {loadingHistory && (
          <div className="flex items-center justify-center gap-2 py-3 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
            {bn ? "আগের চ্যাট লোড হচ্ছে…" : "Loading previous chat…"}
          </div>
        )}
        {sending && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> {bn ? "AI লিখছে…" : "AI is typing…"}
          </div>
        )}
      </div>

      <div className="border-t bg-background p-3">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {samplePrompts.map((p) => (
            <button
              key={p}
              type="button"
              disabled={sending}
              onClick={() => sendMessage(p)}
              className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-300 transition hover:bg-white/[0.09] hover:text-white disabled:opacity-50"
            >
              {p}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="flex gap-2"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              businessType === "CONTENT_CREATOR"
                ? bn ? "ফলোয়ার সেজে মেসেজ লিখুন…" : "Type a test message as a follower…"
                : bn ? "কাস্টমার সেজে মেসেজ লিখুন…" : "Type a test message as a customer…"
            }
            disabled={sending}
          />
          <Button type="submit" size="icon" disabled={sending || !input.trim()} aria-label={bn ? "টেস্ট মেসেজ পাঠান" : "Send test message"}>
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}

/** Inline "পরীক্ষা করে দেখুন / Test Your AI" card shown directly on /dashboard. */
export function SandboxChatPanel({
  publicKey,
  workspaceName,
  businessType = "PRODUCT_STORE",
  lang = "en",
}: {
  publicKey: string;
  workspaceName: string;
  businessType?: BusinessType;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  return (
    <Card className="flex h-[440px] flex-col overflow-hidden border-indigo-500/30">
      <CardHeader className="border-b pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400">
            <Sparkles className="h-4 w-4" />
          </span>
          <span>{bn ? "AI-কে শেখান" : "Train Your AI"}</span>
        </CardTitle>
        <CardDescription>
          {bn
            ? "আসল কাস্টমারদের ডিস্টার্ব না করে এখানেই আপনার AI বটের উত্তর পরীক্ষা ও প্রশিক্ষণ দিন।"
            : "Chat with your AI bot right here to test and train replies before going live."}
        </CardDescription>
      </CardHeader>
      <CardContent className="min-h-0 flex-1 p-0">
        <SandboxChatBody
          publicKey={publicKey}
          workspaceName={workspaceName}
          businessType={businessType}
          lang={lang}
        />
      </CardContent>
    </Card>
  );
}

/** Drawer trigger button for quick access from headers/cards. */
export function SandboxChat({
  publicKey,
  workspaceName,
  businessType = "PRODUCT_STORE",
  lang = "en",
  trigger,
}: {
  publicKey: string;
  workspaceName: string;
  businessType?: BusinessType;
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
            <Sparkles className="h-4 w-4 text-indigo-400" /> {bn ? "AI-কে শেখান" : "Train Your AI"}
          </Button>
        )}
      </SheetTrigger>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b px-5 py-4">
          <SheetTitle className="flex items-center gap-2 text-base">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400">
              <Bot className="h-4 w-4" />
            </span>
            {bn ? `AI-কে শেখান · ${workspaceName}` : `Train Your AI · ${workspaceName}`}
          </SheetTitle>
          <SheetDescription>
            {bn
              ? "আসল কাস্টমারদের ডিস্টার্ব না করে এখানেই আপনার AI বটের উত্তর পরীক্ষা করুন ও ভুল হলে শেখান।"
              : "Test your AI bot's replies here and teach it new rules anytime without messaging real customers."}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1">
          <SandboxChatBody
            publicKey={publicKey}
            workspaceName={workspaceName}
            businessType={businessType}
              lang={lang}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
