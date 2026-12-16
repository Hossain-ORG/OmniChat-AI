"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit3,
  ChevronDown,
  ExternalLink,
  Eye,
  FlaskConical,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Trash2,
  XCircle,
} from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { localDigits } from "@/lib/i18n";
import { formatNumber } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { handleActionResult } from "@/lib/form-feedback";
import { AI_PROVIDER_IDS, AI_PROVIDERS, providerNeedsModel, type AiKeyPurposeId, type AiProviderId } from "@/lib/ai-providers";
import { makeAiKeySchema, type AiKeyInput } from "@/lib/validations/ai-keys";
import {
  deleteAiKeyAction,
  listAiModelsAction,
  resetAiKeyAction,
  saveAiKeyAction,
  testAiKeyAction,
  toggleAiKeyAction,
} from "@/server/actions/ai-keys";
import type { EnvBackupInfo, KeyLimits, KeyUsageNow } from "@/lib/ai-keys";
import type { ActionResult } from "@/lib/action-result";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NumberInput } from "@/components/shared/number-input";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { UrlFilters } from "@/components/shared/url-filters";

export interface AdminAiKeyItem {
  id: string;
  label: string;
  accountEmail: string | null;
  provider: AiProviderId;
  model: string | null;
  baseUrl: string | null;
  purpose: AiKeyPurposeId;
  priority: number;
  keyHint: string;
  enabled: boolean;
  status: "ACTIVE" | "LIMITED" | "INVALID";
  limitedUntil: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
  lastUsedAt: string | null;
  usageCount: number;
  createdAt: string;
  limits: KeyLimits;
  now: KeyUsageNow;
}

type Status = AdminAiKeyItem["status"];

function purposeLabel(p: AiKeyPurposeId, bn: boolean): string {
  if (p === "TEXT") return bn ? "শুধু টেক্সট" : "Text only";
  if (p === "MEDIA") return bn ? "শুধু মিডিয়া (ছবি ও ভয়েস)" : "Media only (photo & voice)";
  return bn ? "সব কাজ" : "Everything";
}

/** 12,500 → "12.5K", for token counts. */
function compact(v: number, lang: Lang): string {
  const text = v >= 1_000_000 ? `${+(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `${+(v / 1000).toFixed(1)}K` : String(v);
  return localDigits(text, lang);
}

/** Today's use is at 80% or more of a daily limit. */
function limitNear(k: AdminAiKeyItem): boolean {
  return Boolean(
    (k.limits.rpd && k.now.dayRequests >= k.limits.rpd * 0.8) || (k.limits.tpd && k.now.dayTokens >= k.limits.tpd * 0.8),
  );
}

function LimitLine({ label, used, limit, lang }: { label: string; used: number; limit: number | null; lang: Lang }) {
  if (!limit) return null;
  return (
    <p className="flex items-center gap-2 tabular-nums">
      <span className="w-9 font-mono text-[11px] text-muted-foreground">{label}</span>
      <span className={used >= limit * 0.8 ? "text-amber-200" : undefined}>
        {compact(used, lang)} / {compact(limit, lang)}
      </span>
    </p>
  );
}

/** A plain-language line for the provider errors an admin is likely to see. */
function explainError(text: string, bn: boolean): string | null {
  if (/too large|tokens per minute|TPM|context[_ ]length|maximum context/i.test(text)) {
    return bn
      ? "এই key একবারে এত বড় রিকোয়েস্ট নিতে পারে না (প্ল্যানের টোকেন লিমিট)। চ্যাট রিপ্লাইয়ে পেজের নির্দেশনা, ক্যাটালগ আর আগের মেসেজ সব যায়, তাই ছোট মেসেজেও রিকোয়েস্ট বড় হয়। এমন রিকোয়েস্ট অটো অন্য key তে যায়; ছোট কাজে (যেমন কমেন্ট বাছাই) এই key চলে।"
      : "This key cannot take a request this big (its plan's token limit). A chat reply carries the page's instructions, catalog and recent messages, so even a short message makes a big request. Such requests go to another key automatically; this key still handles small jobs such as comment checks.";
  }
  if (/PerDay|per[\s_-]?day|daily/i.test(text) && /429|RESOURCE_EXHAUSTED|rate limit/i.test(text)) {
    return bn ? "আজকের লিমিট শেষ হয়েছিল। রিসেটের পর key নিজে থেকেই আবার চালু হয়।" : "The daily limit ran out. The key comes back by itself after the reset.";
  }
  if (/429|RESOURCE_EXHAUSTED|rate limit/i.test(text)) {
    return bn ? "অল্প সময়ের লিমিট শেষ হয়েছিল। কিছুক্ষণ পর key নিজে থেকেই আবার চালু হয়।" : "A short-term limit ran out. The key comes back by itself shortly.";
  }
  if (/API key not valid|API_KEY_INVALID|invalid[\s_-]?api[\s_-]?key|Incorrect API key|401|403|PERMISSION_DENIED/i.test(text)) {
    return bn ? "প্রোভাইডার key টি নিচ্ছে না: key ভুল, ডিলিট করা, বা অ্যাকাউন্ট বন্ধ। নতুন key দিয়ে এডিট করুন।" : "The provider rejects this key: wrong, deleted, or the account is blocked. Edit it with a new key.";
  }
  if (/not found|404/i.test(text)) {
    return bn ? "মডেলের নাম বা URL ভুল। এডিট করে লিস্ট থেকে মডেল বেছে নিন।" : "The model name or URL is wrong. Edit the key and pick a model from the list.";
  }
  if (/insufficient|billing|402|credit balance/i.test(text)) {
    return bn ? "অ্যাকাউন্টে ব্যালেন্স বা ক্রেডিট নেই। রিচার্জ করে \"আবার চালু করুন\" চাপুন।" : "The account is out of balance. Top up, then press Reset.";
  }
  return null;
}

function purposeShort(p: AiKeyPurposeId, bn: boolean): string {
  if (p === "TEXT") return bn ? "শুধু টেক্সট" : "Text";
  if (p === "MEDIA") return bn ? "শুধু মিডিয়া" : "Media";
  return bn ? "সব কাজ" : "All";
}

function purposeVariant(p: AiKeyPurposeId): "brand" | "violet" | "warning" {
  return p === "ALL" ? "brand" : p === "TEXT" ? "violet" : "warning";
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-slate-100">{value}</dd>
    </>
  );
}

function useFormatTime(lang: Lang) {
  return (iso: string | null) => {
    if (!iso) return "—";
    const text = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Dhaka",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
    return localDigits(text, lang);
  };
}

function StatusBadge({ status, enabled, bn }: { status: Status; enabled: boolean; bn: boolean }) {
  if (!enabled) return <Badge variant="muted">{bn ? "বন্ধ করা" : "Off"}</Badge>;
  if (status === "LIMITED")
    return (
      <Badge variant="warning" className="gap-1">
        <Clock className="h-3 w-3" /> {bn ? "লিমিট শেষ" : "Limit reached"}
      </Badge>
    );
  if (status === "INVALID")
    return (
      <Badge variant="destructive" className="gap-1">
        <XCircle className="h-3 w-3" /> {bn ? "কাজ করছে না" : "Invalid"}
      </Badge>
    );
  return (
    <Badge variant="success" className="gap-1">
      <CheckCircle2 className="h-3 w-3" /> {bn ? "চালু" : "Active"}
    </Badge>
  );
}

/** Warns when a key's provider cannot do what its purpose asks. */
function capabilityNote(provider: AiProviderId, purpose: AiKeyPurposeId, bn: boolean): string | null {
  const info = AI_PROVIDERS[provider];
  if (purpose === "TEXT") return null;
  if (info.vision === "no") {
    if (purpose === "MEDIA") {
      return info.audio
        ? bn
          ? `${info.name} ছবি বোঝে না: এই key শুধু ভয়েস মেসেজে চলবে, ছবি অন্য key বা .env এ যাবে।`
          : `${info.name} cannot read photos: this key only transcribes voice; photos go to another key or .env.`
        : bn
          ? `${info.name} ছবি বা ভয়েস কোনোটাই পারে না, তাই এই key কোনো কাজে লাগবে না। "শুধু টেক্সট" বা অন্য প্রোভাইডার দিন।`
          : `${info.name} handles neither photos nor voice, so this key will never be used. Use "Text only" or another provider.`;
    }
    return info.audio
      ? bn
        ? `${info.name} ছবি বোঝে না: এই key টেক্সট আর ভয়েসে চলবে, ছবি অন্য key বা .env এ যাবে।`
        : `${info.name} cannot read photos: this key handles text and voice; photos go to another key or .env.`
      : bn
        ? `${info.name} ছবি বোঝে না: এই key শুধু টেক্সটে চলবে।`
        : `${info.name} cannot read photos: this key will only handle text.`;
  }
  const notes: string[] = [];
  if (info.vision === "model") {
    notes.push(bn ? "যে মডেল দিচ্ছেন সেটা ছবি বোঝে কিনা নিশ্চিত হোন।" : "Make sure the model you set can read photos.");
  }
  if (!info.audio) {
    notes.push(bn ? `ভয়েস মেসেজে ${info.name} চলবে না, সেগুলো অন্য key বা .env এ যাবে।` : `${info.name} cannot transcribe voice; voice goes to another key or .env.`);
  }
  return notes.length ? notes.join(" ") : null;
}

function useRunAction() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const run = async (tag: string, fn: () => Promise<ActionResult>) => {
    setBusy(tag);
    try {
      const res = await fn();
      if (res.ok) toast.success(res.message ?? "Done");
      else toast.error(res.message);
      startTransition(() => router.refresh());
      return res;
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}

export interface AiKeyStats {
  total: number;
  active: number;
  limited: number;
  invalid: number;
}

/** The whole /admin/ai-keys page body; `keys` is already filtered by the URL (see the page). */
export function AiKeysManager({
  keys,
  stats,
  maxPriority,
  providersInUse,
  envKeys,
  defaults,
  lang = "en",
}: {
  keys: AdminAiKeyItem[];
  stats: AiKeyStats;
  /** Highest priority among all keys (not only the filtered ones), for the next key's default. */
  maxPriority: number | null;
  providersInUse: AiProviderId[];
  envKeys: EnvBackupInfo[];
  defaults: { gemini: string; openai: string };
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const fmt = useFormatTime(lang);
  const router = useRouter();
  const { busy, run } = useRunAction();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<AdminAiKeyItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminAiKeyItem | null>(null);
  // Looked up by id so the details follow the list after a refresh (test, reset...).
  const [viewingId, setViewingId] = useState<string | null>(null);
  const viewingNow = keys.find((k) => k.id === viewingId) ?? null;
  // Keep showing the last key while the window animates closed, so it never loses its title.
  const lastViewing = useRef<AdminAiKeyItem | null>(null);
  if (viewingNow) lastViewing.current = viewingNow;
  const viewing = viewingNow ?? lastViewing.current;
  const [envOpen, setEnvOpen] = useState(false);
  const [confirmToggle, setConfirmToggle] = useState<{ key: AdminAiKeyItem; enabled: boolean } | null>(null);
  const modelOf = (k: AdminAiKeyItem) =>
    k.model || (k.provider === "gemini" ? defaults.gemini : k.provider === "openai" ? defaults.openai : AI_PROVIDERS[k.provider].defaultModel) || "—";

  const form = useForm<AiKeyInput>({
    resolver: zodResolver(makeAiKeySchema(lang)),
    mode: "onChange",
    defaultValues: emptyValues(),
  });
  const provider = form.watch("provider");
  const purpose = form.watch("purpose");
  const apiKeyValue = form.watch("apiKey");
  // Open the limits section when editing a key that has some.
  const hasLimitValues = Boolean(editing && (editing.limits.rpm || editing.limits.rpd || editing.limits.tpm || editing.limits.tpd));
  const baseUrlValue = form.watch("baseUrl");
  const providerInfo = AI_PROVIDERS[provider] ?? AI_PROVIDERS.gemini;

  function emptyValues(): AiKeyInput {
    const nextPriority = maxPriority === null ? 100 : Math.min(999, maxPriority + 10);
    return {
      label: "",
      accountEmail: "",
      provider: "gemini",
      model: "",
      baseUrl: "",
      purpose: "ALL",
      priority: nextPriority,
      apiKey: "",
      enabled: true,
      rpmLimit: Number.NaN,
      rpdLimit: Number.NaN,
      tpmLimit: Number.NaN,
      tpdLimit: Number.NaN,
    };
  }

  function openCreate() {
    setEditing(null);
    form.reset(emptyValues());
    setOpen(true);
  }

  function openEdit(k: AdminAiKeyItem) {
    setEditing(k);
    form.reset({
      id: k.id,
      label: k.label,
      accountEmail: k.accountEmail ?? "",
      provider: k.provider,
      model: k.model ?? "",
      baseUrl: k.baseUrl ?? "",
      purpose: k.purpose,
      priority: k.priority,
      apiKey: "",
      enabled: k.enabled,
      rpmLimit: k.limits.rpm ?? Number.NaN,
      rpdLimit: k.limits.rpd ?? Number.NaN,
      tpmLimit: k.limits.tpm ?? Number.NaN,
      tpdLimit: k.limits.tpd ?? Number.NaN,
    });
    setOpen(true);
  }

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await saveAiKeyAction(values);
    if (handleActionResult(res, form)) {
      setOpen(false);
      router.refresh();
    }
  });

  const formNote = capabilityNote(provider, purpose, bn);
  const defaultModel = provider === "gemini" ? defaults.gemini : provider === "openai" ? defaults.openai : providerInfo.defaultModel;

  return (
    <>
      <PageHeader
        eyebrow={bn ? "সুপার অ্যাডমিন" : "Super Admin"}
        title={bn ? "AI key ম্যানেজমেন্ট" : "AI keys"}
        description={
          bn
            ? "একাধিক AI key যোগ করুন। একটার লিমিট শেষ হলে পরেরটা অটো চালু হবে। সব শেষ হলে .env এর key ব্যাকআপ হিসেবে চলবে।"
            : "Add several AI keys. When one hits its limit the next takes over automatically; the .env key is the last backup."
        }
        actions={
          <>
            <Button variant="outline" onClick={() => setEnvOpen(true)}>
              <Server /> {bn ? ".env ব্যাকআপ key" : ".env backup keys"}
            </Button>
            <Button onClick={openCreate}>
              <Plus /> {bn ? "নতুন key" : "Add key"}
            </Button>
          </>
        }
      />

      <StatGrid cols={4} className="mb-6">
        <StatCard label={bn ? "মোট key" : "Total keys"} value={n(stats.total)} icon={<KeyRound />} tone="brand" />
        <StatCard label={bn ? "চালু" : "Active"} value={n(stats.active)} icon={<CheckCircle2 />} tone="emerald" />
        <StatCard label={bn ? "লিমিট শেষ" : "Limit reached"} value={n(stats.limited)} icon={<Clock />} tone="amber" />
        <StatCard label={bn ? "কাজ করছে না" : "Invalid"} value={n(stats.invalid)} icon={<XCircle />} tone="rose" />
      </StatGrid>

      {stats.total > 0 && (
        <UrlFilters
          lang={lang}
          searchKey="q"
          searchPlaceholder={bn ? "নাম, ইমেইল বা মডেল খুঁজুন" : "Search name, email or model"}
          filters={[
            {
              key: "provider",
              label: bn ? "প্রোভাইডার" : "Providers",
              allLabel: bn ? "সব প্রোভাইডার" : "All providers",
              options: providersInUse.map((id) => ({ value: id, label: AI_PROVIDERS[id].name })),
            },
            {
              key: "purpose",
              label: bn ? "কাজ" : "Use",
              allLabel: bn ? "যেকোনো কাজ" : "Any use",
              // Lower-case in the URL: UrlFilters reads "ALL" as "no filter".
              options: (["ALL", "TEXT", "MEDIA"] as const).map((p) => ({ value: p.toLowerCase(), label: purposeShort(p, bn) })),
            },
            {
              key: "status",
              label: bn ? "অবস্থা" : "Status",
              allLabel: bn ? "সব অবস্থা" : "Any status",
              options: [
                { value: "ACTIVE", label: bn ? "চালু" : "Active" },
                { value: "LIMITED", label: bn ? "লিমিট শেষ" : "Limit reached" },
                { value: "INVALID", label: bn ? "কাজ করছে না" : "Invalid" },
                { value: "OFF", label: bn ? "বন্ধ করা" : "Off" },
              ],
            },
          ]}
        />
      )}

      {stats.total === 0 ? (
        <EmptyState
          icon={<KeyRound />}
          title={bn ? "এখনো কোনো key যোগ করা হয়নি" : "No keys added yet"}
          description={bn ? "এখন শুধু .env এর key চলছে।" : "Only the .env key is in use."}
          action={
            <Button onClick={openCreate}>
              <Plus /> {bn ? "নতুন key" : "Add key"}
            </Button>
          }
        />
      ) : keys.length === 0 ? (
        <EmptyState icon={<KeyRound />} title={bn ? "ফিল্টারের সাথে কোনো key মেলেনি" : "No keys match these filters"} />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{bn ? "নাম" : "Name"}</TableHead>
                <TableHead>{bn ? "প্রোভাইডার ও মডেল" : "Provider & model"}</TableHead>
                <TableHead>{bn ? "কাজ" : "Use"}</TableHead>
                <TableHead>{bn ? "অবস্থা" : "Status"}</TableHead>
                <TableHead className="text-right">{bn ? "ব্যবহার" : "Used"}</TableHead>
                <TableHead>{bn ? "চালু/বন্ধ" : "On/Off"}</TableHead>
                <TableHead className="text-right">{bn ? "অ্যাকশন" : "Actions"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {keys.map((k) => {
                const note = capabilityNote(k.provider, k.purpose, bn);
                return (
                  <TableRow key={k.id} className={k.enabled ? undefined : "opacity-60"}>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <span
                          className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                          title={bn ? "Priority: ছোট নম্বর আগে চলে" : "Priority: lower runs first"}
                        >
                          #{localDigits(k.priority, lang)}
                        </span>
                        <span className="font-medium text-white">{k.label}</span>
                        {note && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-label={note} />}
                      </div>
                      <p className="max-w-[220px] truncate text-xs text-muted-foreground">{k.accountEmail || `…${k.keyHint}`}</p>
                    </TableCell>
                    <TableCell>
                      <p className="text-sm text-slate-200">{AI_PROVIDERS[k.provider].name}</p>
                      <p className="max-w-[220px] truncate font-mono text-[11px] text-muted-foreground">{modelOf(k)}</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant={purposeVariant(k.purpose)} className="whitespace-nowrap text-[10px]">
                        {purposeShort(k.purpose, bn)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={k.status} enabled={k.enabled} bn={bn} />
                        {k.enabled && k.status === "ACTIVE" && k.lastError && (
                          <span title={explainError(k.lastError, bn) ?? k.lastError}>
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />
                          </span>
                        )}
                      </div>
                      {k.enabled && k.status === "LIMITED" && k.limitedUntil && (
                        <p className="mt-1 whitespace-nowrap text-[11px] text-amber-200">
                          {bn ? "চালু হবে " : "back "}
                          {fmt(k.limitedUntil)}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {n(k.usageCount)}
                      {Boolean(k.limits.rpd || k.limits.tpd) && (
                        <p className={`whitespace-nowrap text-[11px] ${limitNear(k) ? "text-amber-200" : "text-muted-foreground"}`}>
                          {bn ? "আজ " : "today "}
                          {k.limits.rpd
                            ? `${n(k.now.dayRequests)}/${n(k.limits.rpd)}`
                            : `${compact(k.now.dayTokens, lang)}/${compact(k.limits.tpd ?? 0, lang)} tok`}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={k.enabled}
                        disabled={busy === `toggle:${k.id}`}
                        onCheckedChange={(enabled) => setConfirmToggle({ key: k, enabled })}
                        aria-label={bn ? "key চালু/বন্ধ" : "Turn key on or off"}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          title={bn ? "বিস্তারিত দেখুন" : "View details"}
                          aria-label={bn ? "বিস্তারিত দেখুন" : "View details"}
                          onClick={() => setViewingId(k.id)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          title={bn ? "টেস্ট" : "Test"}
                          aria-label={bn ? "টেস্ট" : "Test"}
                          disabled={busy === `test:${k.id}`}
                          onClick={() => void run(`test:${k.id}`, () => testAiKeyAction(k.id))}
                        >
                          {busy === `test:${k.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FlaskConical className="h-3.5 w-3.5" />}
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          title={bn ? "এডিট" : "Edit"}
                          aria-label={bn ? "এডিট" : "Edit"}
                          onClick={() => openEdit(k)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-rose-400 hover:text-rose-300"
                          title={bn ? "মুছুন" : "Delete"}
                          aria-label={bn ? "মুছুন" : "Delete"}
                          onClick={() => setConfirmDelete(k)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      <Dialog open={envOpen} onOpenChange={setEnvOpen}>
        <DialogContent className="flex max-h-[90vh] max-w-3xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
            <DialogTitle className="flex items-center gap-2">
              <Server className="h-4 w-4 text-sky-400" />
              {bn ? ".env ব্যাকআপ key" : ".env backup keys"}
            </DialogTitle>
            <DialogDescription>
              {bn
                ? "উপরের কোনো key কাজ না করলে এগুলো সব কাজে চলবে। বদলাতে সার্ভারের .env ফাইল এডিট করে রিস্টার্ট দিন। এদের অবস্থা সার্ভার চালু হওয়ার পর থেকে গোনা হয়।"
                : "Used for every task when no key above can take a request. Change them in the server's .env file and restart. Their state is counted since the server started."}
            </DialogDescription>
          </DialogHeader>
          <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{bn ? "নাম" : "Name"}</TableHead>
                <TableHead>{bn ? "মডেল" : "Model"}</TableHead>
                <TableHead>{bn ? "অবস্থা" : "Status"}</TableHead>
                <TableHead className="text-right">{bn ? "ব্যবহার" : "Used"}</TableHead>
                <TableHead>{bn ? "শেষ ব্যবহার" : "Last used"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {envKeys.map((e) => (
                <TableRow key={e.provider} className={e.configured ? undefined : "opacity-60"}>
                  <TableCell>
                    <p className="font-mono text-sm font-medium text-white">{e.envName}</p>
                    {e.primary && <p className="text-[11px] text-muted-foreground">{bn ? "প্রধান (AI_PROVIDER)" : "Primary (AI_PROVIDER)"}</p>}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-slate-300">{e.configured ? e.model : "—"}</TableCell>
                  <TableCell>
                    {e.configured ? <StatusBadge status={e.status} enabled bn={bn} /> : <Badge variant="muted">{bn ? "সেট করা নেই" : "Not set"}</Badge>}
                    {e.status === "LIMITED" && e.limitedUntil && (
                      <p className="mt-1 whitespace-nowrap text-[11px] text-amber-200">
                        {bn ? "চালু হবে " : "back "}
                        {fmt(e.limitedUntil)}
                      </p>
                    )}
                    {e.status !== "ACTIVE" && e.lastError && (
                      <p className="mt-1 max-w-[280px] truncate font-mono text-[11px] text-rose-200" title={e.lastError}>
                        {e.lastError}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{e.configured ? n(e.usageCount) : "—"}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-slate-300">{e.configured ? fmt(e.lastUsedAt) : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={viewingNow !== null} onOpenChange={(o) => !o && setViewingId(null)}>
        <DialogContent className="flex max-h-[90vh] max-w-lg flex-col gap-0 overflow-hidden p-0">
          {viewing && (
            <>
              <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
                <DialogTitle className="flex flex-wrap items-center gap-2">
                  {viewing.label}
                  <StatusBadge status={viewing.status} enabled={viewing.enabled} bn={bn} />
                </DialogTitle>
              </DialogHeader>
              <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-4 text-sm">
                <dl className="grid grid-cols-[140px_1fr] gap-x-3 gap-y-2.5">
                  <DetailRow label={bn ? "ইমেইল" : "Account email"} value={viewing.accountEmail || "—"} />
                  <DetailRow label="API key" value={<span className="font-mono">…{viewing.keyHint}</span>} />
                  <DetailRow label={bn ? "প্রোভাইডার" : "Provider"} value={AI_PROVIDERS[viewing.provider].name} />
                  <DetailRow
                    label={bn ? "মডেল" : "Model"}
                    value={
                      <span className="font-mono">
                        {modelOf(viewing)}
                        {!viewing.model && <span className="ml-1 font-sans text-xs text-muted-foreground">({bn ? "ডিফল্ট" : "default"})</span>}
                      </span>
                    }
                  />
                  {viewing.baseUrl && <DetailRow label="Base URL" value={<span className="break-all font-mono text-xs">{viewing.baseUrl}</span>} />}
                  <DetailRow label={bn ? "কোন কাজে চলবে" : "Use for"} value={purposeLabel(viewing.purpose, bn)} />
                  <DetailRow label="Priority" value={localDigits(viewing.priority, lang)} />
                  <DetailRow label={bn ? "চালু/বন্ধ" : "Switch"} value={viewing.enabled ? (bn ? "চালু" : "On") : bn ? "বন্ধ" : "Off"} />
                  <DetailRow
                    label={bn ? "ব্যবহার" : "Used"}
                    value={`${n(viewing.usageCount)} ${bn ? "বার" : "times"}`}
                  />
                  <DetailRow label={bn ? "শেষ ব্যবহার" : "Last used"} value={fmt(viewing.lastUsedAt)} />
                  <DetailRow
                    label={bn ? "লিমিট" : "Limits"}
                    value={
                      viewing.limits.rpm || viewing.limits.rpd || viewing.limits.tpm || viewing.limits.tpd ? (
                        <div className="space-y-0.5 text-xs">
                          <LimitLine label="RPM" used={viewing.now.minuteRequests} limit={viewing.limits.rpm} lang={lang} />
                          <LimitLine label="RPD" used={viewing.now.dayRequests} limit={viewing.limits.rpd} lang={lang} />
                          <LimitLine label="TPM" used={viewing.now.minuteTokens} limit={viewing.limits.tpm} lang={lang} />
                          <LimitLine label="TPD" used={viewing.now.dayTokens} limit={viewing.limits.tpd} lang={lang} />
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {bn ? "দেওয়া নেই: error দেখে বুঝে নেয়" : "Not set: learnt from errors"}
                        </span>
                      )
                    }
                  />
                  {viewing.status === "LIMITED" && viewing.limitedUntil && (
                    <DetailRow label={bn ? "আবার চালু হবে" : "Back at"} value={<span className="text-amber-200">{fmt(viewing.limitedUntil)}</span>} />
                  )}
                  <DetailRow label={bn ? "যোগ করা হয়েছে" : "Added"} value={fmt(viewing.createdAt)} />
                </dl>

                {viewing.lastError && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">
                      {viewing.status === "ACTIVE" ? (bn ? "শেষ সমস্যা" : "Last problem") : bn ? "শেষ error" : "Last error"} ·{" "}
                      {fmt(viewing.lastErrorAt)}
                    </p>
                    {explainError(viewing.lastError, bn) && (
                      <p
                        className={`rounded-lg border px-3 py-2 text-xs ${
                          viewing.status === "ACTIVE" ? "border-amber-400/20 bg-amber-400/[0.06] text-amber-100" : "border-rose-500/20 bg-rose-500/[0.06] text-rose-100"
                        }`}
                      >
                        {explainError(viewing.lastError, bn)}
                      </p>
                    )}
                    <p
                      className={`whitespace-pre-wrap break-words rounded-lg px-3 py-2 font-mono text-[11px] ${
                        viewing.status === "ACTIVE" ? "bg-white/[0.03] text-slate-400" : "bg-rose-500/[0.06] text-rose-200"
                      }`}
                    >
                      {viewing.lastError}
                    </p>
                  </div>
                )}
                {capabilityNote(viewing.provider, viewing.purpose, bn) && (
                  <p className="flex items-start gap-1.5 rounded-lg border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2 text-xs text-amber-100">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {capabilityNote(viewing.provider, viewing.purpose, bn)}
                  </p>
                )}
              </div>
              <DialogFooter className="shrink-0 flex-wrap gap-2 border-t border-white/[0.08] px-6 py-4 sm:justify-between">
                <Button
                  type="button"
                  variant="ghost"
                  className="text-rose-400 hover:text-rose-300"
                  onClick={() => {
                    setConfirmDelete(viewing);
                    setViewingId(null);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" /> {bn ? "মুছুন" : "Delete"}
                </Button>
                <div className="flex flex-wrap gap-2">
                  {viewing.status !== "ACTIVE" && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy === `reset:${viewing.id}`}
                      onClick={() => void run(`reset:${viewing.id}`, () => resetAiKeyAction(viewing.id))}
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> {bn ? "আবার চালু করুন" : "Reset"}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy === `test:${viewing.id}`}
                    onClick={() => void run(`test:${viewing.id}`, () => testAiKeyAction(viewing.id))}
                  >
                    {busy === `test:${viewing.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FlaskConical className="h-3.5 w-3.5" />}
                    {bn ? "টেস্ট" : "Test"}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      const k = viewing;
                      setViewingId(null);
                      openEdit(k);
                    }}
                  >
                    <Edit3 className="h-3.5 w-3.5" /> {bn ? "এডিট" : "Edit"}
                  </Button>
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[90vh] max-w-lg flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
            <DialogTitle>{editing ? (bn ? "key এডিট করুন" : "Edit key") : bn ? "নতুন AI key" : "New AI key"}</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
              <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="label"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "নাম" : "Name"}</FormLabel>
                        <FormControl>
                          <Input placeholder={bn ? "যেমন: Gemini ১" : "e.g. Gemini 1"} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="accountEmail"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "কোন ইমেইলের key (ঐচ্ছিক)" : "Account email (optional)"}</FormLabel>
                        <FormControl>
                          <Input type="email" placeholder="name@gmail.com" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="provider"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "প্রোভাইডার" : "Provider"}</FormLabel>
                        <Select
                          value={field.value}
                          onValueChange={(v) => {
                            // A model name belongs to one provider.
                            if (v !== field.value) form.setValue("model", "", { shouldValidate: false });
                            field.onChange(v);
                          }}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {AI_PROVIDER_IDS.map((id) => (
                              <SelectItem key={id} value={id}>
                                {AI_PROVIDERS[id].name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="purpose"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "কোন কাজে চলবে" : "Use for"}</FormLabel>
                        <Select value={field.value} onValueChange={(v) => field.onChange(v)}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {(["ALL", "TEXT", "MEDIA"] as const).map((p) => (
                              <SelectItem key={p} value={p}>
                                {purposeLabel(p, bn)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
                  <FormField
                    control={form.control}
                    name="model"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          {bn ? "মডেল" : "Model"}
                          {!providerNeedsModel(provider) && (
                            <span className="ml-1 font-normal text-muted-foreground">{bn ? "(খালি = ডিফল্ট)" : "(empty = default)"}</span>
                          )}
                        </FormLabel>
                        <ModelPicker
                          value={field.value}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          name={field.name}
                          provider={provider}
                          apiKey={apiKeyValue}
                          baseUrl={baseUrlValue}
                          editingId={editing?.id}
                          defaultModel={defaultModel}
                          bn={bn}
                          lang={lang}
                        />
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="priority"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Priority</FormLabel>
                        <FormControl>
                          <NumberInput min={1} max={999} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {provider === "custom" && (
                  <FormField
                    control={form.control}
                    name="baseUrl"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Base URL</FormLabel>
                        <FormControl>
                          <Input className="font-mono" placeholder="https://api.example.com/v1" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}

                <FormField
                  control={form.control}
                  name="apiKey"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="flex items-center justify-between gap-2">
                        <span>API key</span>
                        {providerInfo.keyUrl && (
                          <a
                            href={providerInfo.keyUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-normal text-[#7db4ff] hover:underline"
                          >
                            {bn ? "key কোথায় পাবেন" : "Get a key"} <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </FormLabel>
                      <FormControl>
                        <Input
                          type="password"
                          autoComplete="off"
                          className="font-mono"
                          placeholder={
                            editing && editing.provider !== provider
                              ? bn
                                ? `${providerInfo.name} এর নতুন key দিন`
                                : `Enter the ${providerInfo.name} key`
                              : editing
                              ? bn
                                ? `খালি রাখলে আগের key থাকবে (…${editing.keyHint})`
                                : `Leave empty to keep the current key (…${editing.keyHint})`
                              : "AIza..."
                          }
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <details
                  className="group rounded-xl border border-white/[0.08] bg-white/[0.02] px-3.5 py-2.5"
                  open={hasLimitValues || undefined}
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium text-slate-200">
                    <span>
                      {bn ? "লিমিট" : "Limits"} <span className="font-normal text-muted-foreground">{bn ? "(ঐচ্ছিক)" : "(optional)"}</span>
                    </span>
                    <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    {bn
                      ? "প্রোভাইডারের Limits পেজে যা দেখায় তা দিন (Groq: Settings → Limits, Gemini: AI Studio → Rate limits)। দিলে লিমিট পার হওয়ার আগেই পরের key তে যাবে। খালি রাখলে লিমিটের error এলে তখন বুঝে নেবে।"
                      : "Copy them from the provider's limits page (Groq: Settings → Limits; Gemini: AI Studio → Rate limits). Set, the next key takes over before a limit is hit; empty, limits are learnt from the provider's errors."}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    {(
                      [
                        ["rpmLimit", "RPM", bn ? "মিনিটে রিকোয়েস্ট" : "Requests / minute"],
                        ["rpdLimit", "RPD", bn ? "দিনে রিকোয়েস্ট" : "Requests / day"],
                        ["tpmLimit", "TPM", bn ? "মিনিটে টোকেন" : "Tokens / minute"],
                        ["tpdLimit", "TPD", bn ? "দিনে টোকেন" : "Tokens / day"],
                      ] as const
                    ).map(([name, short, label]) => (
                      <FormField
                        key={name}
                        control={form.control}
                        name={name}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs">
                              {short} <span className="font-normal text-muted-foreground">· {label}</span>
                            </FormLabel>
                            <FormControl>
                              <NumberInput
                                placeholder={bn ? "খালি" : "empty"}
                                name={field.name}
                                ref={field.ref}
                                onBlur={field.onBlur}
                                value={typeof field.value === "number" ? field.value : Number.NaN}
                                onChange={field.onChange}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    ))}
                  </div>
                </details>

                <FormField
                  control={form.control}
                  name="enabled"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-3.5 py-2.5">
                      <FormLabel className="cursor-pointer">{bn ? "চালু রাখুন" : "Turned on"}</FormLabel>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )}
                />

                {formNote && (
                  <p className="flex items-start gap-1.5 rounded-lg border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2 text-xs text-amber-100">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {formNote}
                  </p>
                )}
                {provider === "gemini" && (
                  <p className="text-[11px] text-muted-foreground">
                    {bn
                      ? "লিমিট Google Cloud প্রজেক্ট ধরে গোনা হয়। একই প্রজেক্টের দুইটা key একই লিমিট ভাগ করে, তাই প্রতিটা key আলাদা প্রজেক্ট থেকে নিন।"
                      : "Limits are per Google Cloud project: two keys from the same project share one limit, so take each key from a different project."}
                  </p>
                )}
              </div>
              <DialogFooter className="shrink-0 border-t border-white/[0.08] px-6 py-4">
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  {bn ? "বাতিল" : "Cancel"}
                </Button>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? <Loader2 className="animate-spin" /> : <Save />}
                  {bn ? "সেভ করুন" : "Save"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmToggle !== null}
        onOpenChange={(o) => !o && setConfirmToggle(null)}
        title={
          confirmToggle?.enabled
            ? bn
              ? "key চালু করবেন?"
              : "Turn this key on?"
            : bn
              ? "key বন্ধ করবেন?"
              : "Turn this key off?"
        }
        description={
          confirmToggle
            ? confirmToggle.enabled
              ? bn
                ? `"${confirmToggle.key.label}" আবার AI এর কাজে ব্যবহার হবে।`
                : `"${confirmToggle.key.label}" will be used for AI calls again.`
              : bn
                ? `"${confirmToggle.key.label}" দিয়ে আর কোনো AI কল হবে না, যতক্ষণ না আবার চালু করেন। key টি মুছে যাবে না।`
                : `"${confirmToggle.key.label}" will not be used until you turn it on again. The key is not deleted.`
            : undefined
        }
        confirmLabel={confirmToggle?.enabled ? (bn ? "চালু করুন" : "Turn on") : bn ? "বন্ধ করুন" : "Turn off"}
        cancelLabel={bn ? "বাতিল" : "Cancel"}
        destructive={confirmToggle ? !confirmToggle.enabled : false}
        pending={confirmToggle !== null && busy === `toggle:${confirmToggle.key.id}`}
        onConfirm={async () => {
          if (!confirmToggle) return;
          const { key, enabled } = confirmToggle;
          const res = await run(`toggle:${key.id}`, () => toggleAiKeyAction({ id: key.id, enabled }));
          if (res.ok) setConfirmToggle(null);
        }}
      />

      <ConfirmDialog
        open={confirmDelete !== null}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title={bn ? "key মুছে ফেলবেন?" : "Delete this key?"}
        description={
          confirmDelete
            ? bn
              ? `"${confirmDelete.label}" key টি স্থায়ীভাবে মুছে যাবে। শুধু সাময়িক বন্ধ রাখতে চাইলে মুছে না ফেলে সুইচ বন্ধ করুন।`
              : `"${confirmDelete.label}" will be deleted for good. To pause it instead, turn its switch off.`
            : undefined
        }
        confirmLabel={bn ? "মুছুন" : "Delete"}
        cancelLabel={bn ? "বাতিল" : "Cancel"}
        destructive
        pending={confirmDelete !== null && busy === `delete:${confirmDelete.id}`}
        onConfirm={async () => {
          if (!confirmDelete) return;
          const res = await run(`delete:${confirmDelete.id}`, () => deleteAiKeyAction(confirmDelete.id));
          if (res.ok) setConfirmDelete(null);
        }}
      />
    </>
  );
}


/**
 * Model field: type any name, or pick from the list. The list comes live from the provider
 * (GET /models with the key typed, or the saved key when editing); until then it shows a few
 * suggestions.
 */
function ModelPicker({
  value,
  onChange,
  onBlur,
  name,
  provider,
  apiKey,
  baseUrl,
  editingId,
  defaultModel,
  bn,
  lang,
}: {
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  name: string;
  provider: AiProviderId;
  apiKey: string;
  baseUrl: string;
  editingId?: string;
  defaultModel?: string;
  bn: boolean;
  lang: Lang;
}) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<{ sig: string; models: string[] } | null>(null);
  const [failed, setFailed] = useState<{ sig: string; message: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);

  const info = AI_PROVIDERS[provider];
  const sig = `${provider}|${apiKey.trim()}|${baseUrl.trim()}|${editingId ?? ""}`;
  const live = loaded?.sig === sig ? loaded.models : null;
  const error = failed?.sig === sig ? failed.message : null;
  const canLoad = (apiKey.trim().length >= 10 || Boolean(editingId)) && (provider !== "custom" || Boolean(baseUrl.trim()));

  const load = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const res = await listAiModelsAction({
        provider,
        apiKey: apiKey.trim() || undefined,
        id: editingId,
        baseUrl: baseUrl.trim() || undefined,
      });
      if (res.ok) {
        setLoaded({ sig, models: res.data?.models ?? [] });
        setFailed(null);
      } else {
        setFailed({ sig, message: res.message });
      }
    } finally {
      setLoading(false);
    }
  };

  const openList = () => {
    setOpen(true);
    if (canLoad && !live && !error) void load();
  };

  const base = live ?? [...new Set([defaultModel, ...info.suggestedModels].filter((m): m is string => Boolean(m)))];
  const q = value.trim().toLowerCase();
  // An exact pick shows the whole list again, so another can be chosen.
  const options = !q || base.some((m) => m.toLowerCase() === q) ? base : base.filter((m) => m.toLowerCase().includes(q));
  const shown = options.slice(0, 200);

  const pick = (m: string) => {
    onChange(m);
    setOpen(false);
    setActive(-1);
  };

  return (
    <div className="relative">
      <div className="relative">
        <FormControl>
          <Input
            name={name}
            value={value}
            autoComplete="off"
            className="pr-9 font-mono"
            placeholder={defaultModel || info.modelHint}
            onChange={(e) => {
              onChange(e.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onFocus={openList}
            onBlur={() => {
              setOpen(false);
              onBlur();
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" && open) {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                if (!open) openList();
                setActive((i) => Math.min(shown.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter" && open && active >= 0 && shown[active]) {
                e.preventDefault();
                pick(shown[active]);
              }
            }}
          />
        </FormControl>
        <button
          type="button"
          tabIndex={-1}
          aria-label={bn ? "মডেলের লিস্ট" : "Model list"}
          className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground hover:text-white"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => (open ? setOpen(false) : openList())}
        >
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </div>

      {open && (
        <div
          className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-elevated"
          onMouseDown={(e) => e.preventDefault()}
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-2.5 py-1.5 text-[11px] text-muted-foreground">
            <span className="truncate">
              {loading
                ? bn
                  ? "প্রোভাইডার থেকে মডেল আনা হচ্ছে..."
                  : "Loading models from the provider..."
                : live
                  ? bn
                    ? `${info.name} এর মডেল (${localDigits(live.length, lang)}টা)`
                    : `${info.name} models (${live.length})`
                  : canLoad
                    ? bn
                      ? "সাজেশন"
                      : "Suggestions"
                    : bn
                      ? "সাজেশন · key দিলে আসল লিস্ট আসবে"
                      : "Suggestions · enter the key for the full list"}
            </span>
            {canLoad && (
              <button
                type="button"
                className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[#7db4ff] hover:bg-white/[0.06] disabled:opacity-50"
                disabled={loading}
                onClick={() => void load()}
              >
                {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                {live ? (bn ? "আবার আনুন" : "Reload") : bn ? "লিস্ট আনুন" : "Load list"}
              </button>
            )}
          </div>
          {error && <p className="border-b border-white/[0.06] px-2.5 py-1.5 text-[11px] text-rose-300">{error}</p>}
          <div className="scrollbar-thin max-h-56 overflow-y-auto py-1">
            {shown.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-muted-foreground">
                {value.trim()
                  ? bn
                    ? "লিস্টে মেলেনি, যা লিখেছেন সেটাই সেভ হবে"
                    : "Not in the list; what you typed will be saved"
                  : bn
                    ? "কোনো মডেল নেই, নাম টাইপ করুন"
                    : "No models; type a name"}
              </p>
            ) : (
              shown.map((m, i) => (
                <button
                  key={m}
                  type="button"
                  className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left font-mono text-xs ${
                    i === active ? "bg-white/[0.08] text-white" : "text-slate-200 hover:bg-white/[0.05]"
                  }`}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(m)}
                >
                  <span className="truncate">{m}</span>
                  {m === value.trim() ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : m === defaultModel ? (
                    <span className="shrink-0 font-sans text-[10px] text-muted-foreground">{bn ? "ডিফল্ট" : "default"}</span>
                  ) : null}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
