import crypto from "node:crypto";
import OpenAI, { toFile } from "openai";
import type { AiKeyPurpose, AiKeyStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { sendAdminAiKeyAlert } from "@/lib/notifications";
import { AI_PROVIDERS, isAiProviderId, type AiProviderId } from "@/lib/ai-providers";

/**
 * AI key pool. The Super Admin adds keys in /admin/ai-keys, each for all calls, text only, or
 * photo / voice calls. Every AI call goes through `runWithAiKeys`: it takes the first usable key for
 * the task, and when a key hits its limit (429) or is rejected (401/403), marks it and retries the
 * same request on the next key. The keys in .env are the last fallback for every task.
 *
 * Key state lives in the database; the .env keys' state lives in memory (one PM2 process, see
 * deploy/ecosystem.config.cjs), so a restart clears it.
 */

/** TEXT: no photo or voice in the request. MEDIA: carries a photo. AUDIO: voice message to text. */
export type AiTask = "TEXT" | "MEDIA" | "AUDIO";

// ---------------------------------------------------------------------------
// Encryption at rest (AES-256-GCM, key derived from AUTH_SECRET)
// ---------------------------------------------------------------------------

function cipherKey(): Buffer {
  return crypto.createHash("sha256").update(`ai-provider-keys:${env.authSecret}`).digest();
}

export function encryptApiKey(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", cipherKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(":");
}

export function decryptApiKey(stored: string): string | null {
  try {
    const [version, iv, tag, data] = stored.split(":");
    if (version !== "v1" || !iv || !tag || !data) return null;
    const decipher = crypto.createDecipheriv("aes-256-gcm", cipherKey(), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export function keyHintOf(apiKey: string): string {
  return apiKey.trim().slice(-4);
}

// ---------------------------------------------------------------------------
// Candidates
// ---------------------------------------------------------------------------

export interface Candidate {
  /** Database id, or "env:<provider>" for a .env key. */
  ref: string;
  dbId?: string;
  label: string;
  provider: AiProviderId;
  model: string;
  baseURL?: string;
  apiKey: string;
  /** Limits the admin entered for this key; .env keys have none. */
  limits?: KeyLimits;
}

/** Optional limits from the provider's console. Unset ones are learnt from the provider's errors. */
export interface KeyLimits {
  rpm: number | null;
  rpd: number | null;
  tpm: number | null;
  tpd: number | null;
}

interface PoolKey {
  id: string;
  label: string;
  provider: AiProviderId;
  model: string;
  baseURL?: string;
  purpose: AiKeyPurpose;
  apiKey: string | null;
  status: AiKeyStatus;
  limitedUntil: number | null;
  limits: KeyLimits;
}

function resolveModel(provider: AiProviderId, model: string | null | undefined): string {
  const set = model?.trim();
  if (set) return set;
  if (provider === "gemini") return env.geminiModel;
  if (provider === "openai") return env.openaiModel;
  return AI_PROVIDERS[provider].defaultModel ?? "";
}

function resolveBaseUrl(provider: AiProviderId, baseUrl: string | null | undefined): string | undefined {
  return provider === "custom" ? baseUrl?.trim() || undefined : AI_PROVIDERS[provider].baseURL;
}

const POOL_TTL_MS = 15_000;
let poolCache: { at: number; keys: PoolKey[] } | null = null;

/** Call after any admin change to the keys so the next AI call sees it. */
export function invalidateAiKeyCache(): void {
  poolCache = null;
  tooLargeAt.clear();
}

/**
 * Smallest request (in characters) each key refused as too large, e.g. Groq's free tier caps one
 * request at its tokens-per-minute limit. Bigger requests skip that key instead of failing on it
 * first. In memory: a restart or any admin change to the keys forgets it.
 */
const tooLargeAt = new Map<string, number>();
const TOO_LARGE = /too large|context[_ ]length|maximum context|tokens per minute|TPM/i;

async function loadPool(): Promise<PoolKey[]> {
  if (poolCache && Date.now() - poolCache.at < POOL_TTL_MS) return poolCache.keys;
  const rows = await prisma.aiProviderKey.findMany({
    where: { enabled: true },
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
  });
  const keys: PoolKey[] = [];
  for (const r of rows) {
    if (!isAiProviderId(r.provider)) continue;
    const apiKey = decryptApiKey(r.encryptedKey);
    if (!apiKey && r.status !== "INVALID") {
      // AUTH_SECRET changed since the key was saved: it has to be entered again.
      void prisma.aiProviderKey
        .updateMany({
          where: { id: r.id },
          data: { status: "INVALID", lastError: "Stored key could not be decrypted (AUTH_SECRET changed?). Enter the key again.", lastErrorAt: new Date() },
        })
        .catch(() => undefined);
    }
    // After a restart, carry on with today's count from the database.
    if (!usage.has(r.id) && r.dayKey && r.dayKey === dayKeyFor(r.provider)) {
      usage.set(r.id, { minute: [], dayKey: r.dayKey, dayRequests: r.dayRequests, dayTokens: r.dayTokens });
    }
    keys.push({
      id: r.id,
      label: r.label,
      provider: r.provider,
      model: resolveModel(r.provider, r.model),
      baseURL: resolveBaseUrl(r.provider, r.baseUrl),
      purpose: r.purpose,
      apiKey,
      status: apiKey ? r.status : "INVALID",
      limitedUntil: r.limitedUntil?.getTime() ?? null,
      limits: { rpm: r.rpmLimit, rpd: r.rpdLimit, tpm: r.tpmLimit, tpd: r.tpdLimit },
    });
  }
  poolCache = { at: Date.now(), keys };
  return keys;
}

function canDo(provider: AiProviderId, task: AiTask): boolean {
  const info = AI_PROVIDERS[provider];
  if (task === "MEDIA") return info.vision !== "no";
  if (task === "AUDIO") return info.audio !== null;
  return true;
}

interface EnvKeyState {
  status: AiKeyStatus;
  limitedUntil: number | null;
  lastError?: string;
  lastErrorAt?: number;
  usageCount: number;
  lastUsedAt?: number;
}

const envState = new Map<AiProviderId, EnvKeyState>();
/** A .env key marked invalid is tried again after this long (it can only change with a restart, but a misread error should not stop it for good). */
const ENV_INVALID_RETRY_MS = 30 * 60_000;

function envStateOf(provider: AiProviderId): EnvKeyState {
  let s = envState.get(provider);
  if (!s) {
    s = { status: "ACTIVE", limitedUntil: null, usageCount: 0 };
    envState.set(provider, s);
  }
  return s;
}

function envCandidates(): Candidate[] {
  const list: Candidate[] = [];
  const add = (provider: "gemini" | "openai", apiKey: string | undefined) => {
    if (!apiKey) return;
    list.push({
      ref: `env:${provider}`,
      label: `.env ${provider === "gemini" ? "GEMINI_API_KEY" : "OPENAI_API_KEY"}`,
      provider,
      model: resolveModel(provider, null),
      baseURL: AI_PROVIDERS[provider].baseURL,
      apiKey,
    });
  };
  const order: Array<"gemini" | "openai"> = env.aiProvider === "gemini" ? ["gemini", "openai"] : ["openai", "gemini"];
  for (const p of order) add(p, p === "gemini" ? env.geminiApiKey : env.openaiApiKey);
  return list;
}

function isUsable(status: AiKeyStatus, limitedUntil: number | null, now: number): boolean {
  if (status === "ACTIVE") return true;
  if (status === "LIMITED") return !limitedUntil || limitedUntil <= now;
  return false;
}

async function candidatesFor(task: AiTask): Promise<Candidate[]> {
  const now = Date.now();
  const purposes: AiKeyPurpose[] = task === "TEXT" ? ["TEXT", "ALL"] : ["MEDIA", "ALL"];
  let pool: PoolKey[] = [];
  try {
    pool = await loadPool();
  } catch (err) {
    console.warn("[ai-keys] Could not load the key pool, using .env keys:", err);
  }
  const list: Candidate[] = [];
  for (const purpose of purposes) {
    for (const k of pool) {
      if (k.purpose !== purpose || !k.apiKey || !k.model || !canDo(k.provider, task)) continue;
      if (!isUsable(k.status, k.limitedUntil, now)) continue;
      list.push({
        ref: k.id,
        dbId: k.id,
        label: k.label,
        provider: k.provider,
        model: k.model,
        baseURL: k.baseURL,
        apiKey: k.apiKey,
        limits: k.limits,
      });
    }
  }
  const envList = envCandidates().filter((c) => canDo(c.provider, task));
  for (const c of envList) {
    const s = envStateOf(c.provider);
    const usable =
      s.status === "INVALID" ? (s.lastErrorAt ?? 0) + ENV_INVALID_RETRY_MS <= now : isUsable(s.status, s.limitedUntil, now);
    if (usable) list.push(c);
  }
  // Every key is resting: try the .env keys anyway rather than fail without asking.
  if (list.length === 0) list.push(...envList);
  return list;
}

// ---------------------------------------------------------------------------
// Counting use against the limits the admin entered
// ---------------------------------------------------------------------------

interface UsageWindow {
  /** Calls in the last minute. */
  minute: Array<{ at: number; tokens: number }>;
  dayKey: string;
  dayRequests: number;
  dayTokens: number;
}

const usage = new Map<string, UsageWindow>();

/** The provider's day: Google resets its daily quota at midnight Pacific; others are counted by UTC day. */
export function dayKeyFor(provider: string, now = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: provider === "gemini" ? "America/Los_Angeles" : "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(now));
}

function nextDayStart(provider: AiProviderId, now = Date.now()): number {
  if (provider === "gemini") return nextPacificMidnight(now);
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) + 60_000;
}

function usageOf(c: Pick<Candidate, "ref" | "provider">, now = Date.now()): UsageWindow {
  const today = dayKeyFor(c.provider, now);
  let u = usage.get(c.ref);
  if (!u) {
    u = { minute: [], dayKey: today, dayRequests: 0, dayTokens: 0 };
    usage.set(c.ref, u);
  }
  if (u.dayKey !== today) Object.assign(u, { dayKey: today, dayRequests: 0, dayTokens: 0 });
  u.minute = u.minute.filter((m) => m.at > now - 60_000);
  return u;
}

/** Characters per token, learnt from each provider's reported usage (Bangla takes more tokens than English). */
const charsPerToken = new Map<AiProviderId, number>();
const DEFAULT_CHARS_PER_TOKEN = 2.5;
/** Reply tokens reserved when a request sets no max_tokens. */
const DEFAULT_REPLY_TOKENS = 700;

function estimateTokens(provider: AiProviderId, size: number, maxOut?: number | null): number {
  return Math.ceil(size / (charsPerToken.get(provider) ?? DEFAULT_CHARS_PER_TOKEN)) + (maxOut ?? DEFAULT_REPLY_TOKENS);
}

function learnCharsPerToken(provider: AiProviderId, size: number, promptTokens: number | undefined): void {
  if (!promptTokens || promptTokens < 50 || size < 200) return;
  const ratio = size / promptTokens;
  const prev = charsPerToken.get(provider);
  charsPerToken.set(provider, prev ? prev * 0.7 + ratio * 0.3 : ratio);
}

type LimitCheck = { ok: true } | { ok: false; day: boolean; reason: string };

/** Would this call break a limit the admin entered? Unset limits never block. */
export function checkLimits(c: Candidate, tokens: number, now = Date.now()): LimitCheck {
  const l = c.limits;
  if (!l || (!l.rpm && !l.rpd && !l.tpm && !l.tpd)) return { ok: true };
  const u = usageOf(c, now);
  const minuteTokens = u.minute.reduce((n, m) => n + m.tokens, 0);
  if (l.tpm && tokens > l.tpm) return { ok: false, day: false, reason: `Request (~${tokens} tokens) is over this key's TPM limit (${l.tpm})` };
  if (l.rpd && u.dayRequests >= l.rpd) return { ok: false, day: true, reason: `Daily request limit reached (${u.dayRequests}/${l.rpd} RPD, set in the panel)` };
  if (l.tpd && u.dayTokens >= l.tpd) return { ok: false, day: true, reason: `Daily token limit reached (${u.dayTokens}/${l.tpd} TPD, set in the panel)` };
  if (l.tpd && u.dayTokens + tokens > l.tpd) return { ok: false, day: false, reason: "Not enough tokens left today for this request" };
  if (l.rpm && u.minute.length >= l.rpm) return { ok: false, day: false, reason: "Requests-per-minute limit reached" };
  if (l.tpm && minuteTokens + tokens > l.tpm) return { ok: false, day: false, reason: "Tokens-per-minute limit reached" };
  return { ok: true };
}

export function countUse(c: Candidate, tokens: number, now = Date.now()): void {
  const u = usageOf(c, now);
  u.minute.push({ at: now, tokens });
  u.dayRequests += 1;
  u.dayTokens += tokens;
}

/** Corrects the estimate counted for the last call once the provider reports what it used. */
function correctTokens(c: Candidate, estimated: number, actual: number): void {
  const u = usage.get(c.ref);
  if (!u || !Number.isFinite(actual) || actual <= 0) return;
  const last = u.minute[u.minute.length - 1];
  if (last) last.tokens = Math.max(0, last.tokens - estimated + actual);
  u.dayTokens = Math.max(0, u.dayTokens - estimated + actual);
}

export interface KeyUsageNow {
  minuteRequests: number;
  minuteTokens: number;
  dayRequests: number;
  dayTokens: number;
}

/** A key's use this minute and today; `stored` is the database's count, used until this process has its own. */
export function keyUsageNow(
  id: string,
  provider: string,
  stored: { dayKey: string | null; dayRequests: number; dayTokens: number },
): KeyUsageNow {
  const u = usage.get(id);
  if (u && isAiProviderId(provider)) {
    const fresh = usageOf({ ref: id, provider });
    return {
      minuteRequests: fresh.minute.length,
      minuteTokens: fresh.minute.reduce((n, m) => n + m.tokens, 0),
      dayRequests: fresh.dayRequests,
      dayTokens: fresh.dayTokens,
    };
  }
  const today = stored.dayKey !== null && stored.dayKey === dayKeyFor(provider);
  return { minuteRequests: 0, minuteTokens: 0, dayRequests: today ? stored.dayRequests : 0, dayTokens: today ? stored.dayTokens : 0 };
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

type Failure =
  | { kind: "limit"; until: number; reason: string }
  | { kind: "invalid"; reason: string }
  | { kind: "transient"; reason: string }
  /** This provider or model cannot take this request (too big, no photos, no tools); another may. */
  | { kind: "unsupported"; reason: string }
  | { kind: "request"; reason: string };

function errorText(err: unknown): string {
  const e = err as { message?: unknown; error?: unknown } | null;
  let body = "";
  try {
    body = e?.error ? JSON.stringify(e.error) : "";
  } catch {
    body = "";
  }
  return `${typeof e?.message === "string" ? e.message : String(err)} ${body}`.trim();
}

/** Next Google daily quota reset (midnight US Pacific), plus two minutes. */
function nextPacificMidnight(now = Date.now()): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(now));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const elapsed = ((get("hour") % 24) * 3600 + get("minute") * 60 + get("second")) * 1000;
  return now + (86_400_000 - elapsed) + 120_000;
}

/** "1h2m3.5s", "26.4s", "450ms" → seconds. */
function durationSeconds(text: string): number | null {
  const m = text.match(/^(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m(?!s))?(?:(\d+(?:\.\d+)?)s)?(?:(\d+(?:\.\d+)?)ms)?$/i);
  if (!m || !m.slice(1).some(Boolean)) return null;
  const [, h, min, sec, ms] = m.map((v) => (v ? Number(v) : 0));
  return h * 3600 + min * 60 + sec + ms / 1000;
}

/** How long the provider asks us to wait: Retry-After header, Gemini's retryDelay, or "try again in 1m26s" (OpenAI, Groq). */
function retryDelaySeconds(err: unknown, text: string): number | null {
  const header = (err as { headers?: { get?: (name: string) => string | null } } | null)?.headers?.get?.("retry-after");
  if (header && Number.isFinite(Number(header))) return Number(header);
  const phrase = text.match(/(?:retry|try again) in\s*([\dhms.]+)/i);
  if (phrase) {
    const secs = durationSeconds(phrase[1].replace(/\.$/, ""));
    if (secs !== null) return secs;
  }
  const gemini = text.match(/retryDelay\\?"?\s*:\s*\\?"([\d.]+)s/i);
  return gemini ? Number(gemini[1]) : null;
}

const MAX_REST_S = 26 * 3600;

export function classifyAiError(err: unknown): Failure {
  const status = (err as { status?: unknown } | null)?.status;
  const code = typeof status === "number" ? status : undefined;
  const text = errorText(err);
  const reason = text.replace(/\s+/g, " ").slice(0, 400);
  const now = Date.now();

  if (code === 429 || (code !== undefined && code < 500 && /RESOURCE_EXHAUSTED/i.test(text))) {
    // Google's daily quota resets at midnight Pacific; its retryDelay on these is only a few seconds.
    if (/PerDay/i.test(text)) return { kind: "limit", until: nextPacificMidnight(now), reason };
    const secs = retryDelaySeconds(err, text);
    if (secs !== null) return { kind: "limit", until: now + Math.min(MAX_REST_S, Math.max(10, Math.ceil(secs))) * 1000, reason };
    if (/per[\s_-]?day|daily/i.test(text)) return { kind: "limit", until: nextPacificMidnight(now), reason };
    if (/insufficient_quota|exceeded your current quota|billing/i.test(text)) return { kind: "limit", until: now + 60 * 60_000, reason };
    return { kind: "limit", until: now + 60_000, reason };
  }
  if (code === 402) return { kind: "limit", until: now + 60 * 60_000, reason };
  if (code === 401 || code === 403) return { kind: "invalid", reason };
  if (code === 400 && /API key not valid|API_KEY_INVALID|invalid[\s_-]?api[\s_-]?key|Incorrect API key/i.test(text)) {
    return { kind: "invalid", reason };
  }
  if (code === 404) return { kind: "invalid", reason: `Model or endpoint not found: ${reason}` };
  if (
    code === 413 ||
    (code === 400 &&
      /does not support|not supported|unsupported|image input|multimodal|context[_ ]length|maximum context|too large|tool_use_failed|failed to call a function/i.test(text))
  ) {
    return { kind: "unsupported", reason };
  }
  if (code !== undefined && (code >= 500 || code === 408 || code === 409)) return { kind: "transient", reason };
  if (code === undefined) {
    const name = (err as { name?: unknown } | null)?.name;
    if (
      (typeof name === "string" && /Connection|Timeout|Abort/i.test(name)) ||
      /fetch failed|ECONNRESET|ETIMEDOUT|ENOTFOUND|socket hang up|timed? ?out/i.test(text)
    ) {
      return { kind: "transient", reason };
    }
  }
  return { kind: "request", reason };
}

// ---------------------------------------------------------------------------
// State updates
// ---------------------------------------------------------------------------

const pendingUsage = new Map<string, { count: number; at: Date }>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;

async function flushUsage(): Promise<void> {
  const entries = [...pendingUsage.entries()];
  pendingUsage.clear();
  await Promise.allSettled(
    entries.map(([id, p]) => {
      const day = usage.get(id);
      return prisma.aiProviderKey.updateMany({
        where: { id },
        data: {
          usageCount: { increment: p.count },
          lastUsedAt: p.at,
          ...(day ? { dayKey: day.dayKey, dayRequests: day.dayRequests, dayTokens: day.dayTokens } : {}),
        },
      });
    }),
  );
}

function cachedKey(id: string): PoolKey | undefined {
  return poolCache?.keys.find((k) => k.id === id);
}

function recordSuccess(c: Candidate): void {
  if (!c.dbId) {
    const s = envStateOf(c.provider);
    s.usageCount += 1;
    s.lastUsedAt = Date.now();
    if (s.status !== "ACTIVE") {
      s.status = "ACTIVE";
      s.limitedUntil = null;
    }
    return;
  }
  const id = c.dbId;
  const prev = pendingUsage.get(id);
  pendingUsage.set(id, { count: (prev?.count ?? 0) + 1, at: new Date() });
  if (!flushTimer) {
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flushUsage();
    }, 20_000);
    flushTimer.unref?.();
  }
  const k = cachedKey(id);
  if (k && k.status !== "ACTIVE") {
    // A rested key answered again.
    k.status = "ACTIVE";
    k.limitedUntil = null;
    void prisma.aiProviderKey
      .updateMany({ where: { id }, data: { status: "ACTIVE", limitedUntil: null } })
      .catch(() => undefined);
  }
}

const lastAlertAt = new Map<string, number>();
const ALERT_EVERY_MS = 10 * 60_000;
/** Per-minute limits come and go on their own; only longer rests are worth a toast. */
const ALERT_MIN_REST_MS = 10 * 60_000;

function alertOnce(ref: string, alert: { titleBn: string; titleEn: string; detail?: string; detailBn?: string }): void {
  const now = Date.now();
  if ((lastAlertAt.get(ref) ?? 0) + ALERT_EVERY_MS > now) return;
  lastAlertAt.set(ref, now);
  void sendAdminAiKeyAlert(alert).catch(() => undefined);
}

function formatUntil(ms: number): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ms));
}

async function markLimited(c: Candidate, until: number, reason: string): Promise<void> {
  if (!c.dbId) {
    const s = envStateOf(c.provider);
    Object.assign(s, { status: "LIMITED" as const, limitedUntil: until, lastError: reason, lastErrorAt: Date.now() });
  } else {
    const k = cachedKey(c.dbId);
    if (k) {
      k.status = "LIMITED";
      k.limitedUntil = until;
    }
    await prisma.aiProviderKey
      .updateMany({
        where: { id: c.dbId },
        data: { status: "LIMITED", limitedUntil: new Date(until), lastError: reason, lastErrorAt: new Date(), failCount: { increment: 1 } },
      })
      .catch(() => undefined);
  }
  if (until - Date.now() >= ALERT_MIN_REST_MS) {
    alertOnce(c.ref, {
      titleBn: `AI key এর লিমিট শেষ: ${c.label}`,
      titleEn: `AI key hit its limit: ${c.label}`,
      detail: `${c.provider} · until ${formatUntil(until)} (BD)`,
      detailBn: `${c.provider} · ${formatUntil(until)} পর্যন্ত বন্ধ থাকবে`,
    });
  }
}

async function markInvalid(c: Candidate, reason: string): Promise<void> {
  if (!c.dbId) {
    const s = envStateOf(c.provider);
    Object.assign(s, { status: "INVALID" as const, limitedUntil: null, lastError: reason, lastErrorAt: Date.now() });
  } else {
    const k = cachedKey(c.dbId);
    if (k) k.status = "INVALID";
    await prisma.aiProviderKey
      .updateMany({
        where: { id: c.dbId },
        data: { status: "INVALID", limitedUntil: null, lastError: reason, lastErrorAt: new Date(), failCount: { increment: 1 } },
      })
      .catch(() => undefined);
  }
  alertOnce(c.ref, {
    titleBn: `AI key কাজ করছে না: ${c.label}`,
    titleEn: `AI key rejected: ${c.label}`,
    detail: reason.slice(0, 140),
  });
}

async function recordRequestError(c: Candidate, reason: string): Promise<void> {
  if (!c.dbId) {
    const s = envStateOf(c.provider);
    s.lastError = reason;
    s.lastErrorAt = Date.now();
    return;
  }
  await prisma.aiProviderKey
    .updateMany({ where: { id: c.dbId }, data: { lastError: reason, lastErrorAt: new Date(), failCount: { increment: 1 } } })
    .catch(() => undefined);
}

// ---------------------------------------------------------------------------
// Running a call
// ---------------------------------------------------------------------------

const clients = new Map<string, OpenAI>();

function clientFor(c: Candidate): OpenAI {
  const cacheKey = `${c.baseURL ?? "openai"}|${c.apiKey}`;
  let client = clients.get(cacheKey);
  if (!client) {
    if (clients.size > 50) clients.clear();
    // Retries are done here, across keys, so the SDK must not retry on its own.
    client = new OpenAI({ apiKey: c.apiKey, baseURL: c.baseURL, timeout: 45_000, maxRetries: 0 });
    clients.set(cacheKey, client);
  }
  return client;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function noKeyError(task: AiTask): Error {
  return new Error(
    task === "AUDIO"
      ? "No AI key can transcribe voice (add a Gemini, OpenAI or Groq key, or set GEMINI_API_KEY / OPENAI_API_KEY)"
      : "No AI key is available: add one in Super Admin → AI keys, or set GEMINI_API_KEY / OPENAI_API_KEY",
  );
}

async function runWithAiKeys<T>(
  task: AiTask,
  fn: (c: Candidate) => Promise<T>,
  opts: { preferProvider?: AiProviderId; size?: number; maxOut?: number | null } = {},
): Promise<{ value: T; candidate: Candidate; estimated: number }> {
  let candidates = await candidatesFor(task);
  if (opts.preferProvider) {
    const p = opts.preferProvider;
    // Stable: keeps priority order within each group.
    candidates = [...candidates.filter((c) => c.provider === p), ...candidates.filter((c) => c.provider !== p)];
  }
  const size = opts.size;
  if (size) {
    // Skip keys that already refused a request this big, unless that leaves none to try.
    const fits = candidates.filter((c) => size < (tooLargeAt.get(c.ref) ?? Infinity) * 0.95);
    if (fits.length > 0) candidates = fits;
  }
  const estimateFor = (c: Candidate) => (size ? estimateTokens(c.provider, size, opts.maxOut) : 0);
  {
    // Keys over a limit the admin entered are skipped; a used-up daily limit rests the key until tomorrow.
    const within: Candidate[] = [];
    for (const c of candidates) {
      const check = checkLimits(c, estimateFor(c));
      if (check.ok) within.push(c);
      else if (check.day) await markLimited(c, nextDayStart(c.provider), check.reason);
    }
    // Our count can be wrong (the key is shared, or used elsewhere): when it blocks every key, ask anyway.
    if (within.length > 0) candidates = within;
  }
  if (candidates.length === 0) throw noKeyError(task);

  let lastErr: unknown = null;
  let requestFailures = 0;
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    // The last key gets one extra try, as a single key did before the pool existed.
    const delays = i === candidates.length - 1 ? [800, 1600] : [800];
    for (let attempt = 0; ; attempt++) {
      try {
        const value = await fn(c);
        const estimated = estimateFor(c);
        countUse(c, estimated);
        recordSuccess(c);
        return { value, candidate: c, estimated };
      } catch (err) {
        lastErr = err;
        const f = classifyAiError(err);
        if (f.kind === "transient") {
          if (attempt < delays.length) {
            await sleep(delays[attempt]);
            continue;
          }
          break;
        }
        if (f.kind === "limit") {
          await markLimited(c, f.until, f.reason);
          break;
        }
        if (f.kind === "invalid") {
          await markInvalid(c, f.reason);
          break;
        }
        if (f.kind === "unsupported") {
          if (size && TOO_LARGE.test(f.reason)) tooLargeAt.set(c.ref, Math.min(size, tooLargeAt.get(c.ref) ?? Infinity));
          await recordRequestError(c, f.reason);
          break;
        }
        // The provider refused this request itself (bad parameter, a model without tools...).
        // Another provider may take it, but do not repeat a broken request on every key.
        await recordRequestError(c, f.reason);
        if (++requestFailures >= 2) throw err;
        break;
      }
    }
  }
  if (candidates.length > 0) {
    alertOnce(`all:${task}`, {
      titleBn: task === "TEXT" ? "সব টেক্সট AI key ব্যর্থ হয়েছে" : "সব মিডিয়া AI key ব্যর্থ হয়েছে",
      titleEn: task === "TEXT" ? "Every text AI key failed" : "Every media AI key failed",
      detail: "Super Admin → AI keys",
      detailBn: "সুপার অ্যাডমিন → AI key পেজে দেখুন",
    });
  }
  throw lastErr ?? noKeyError(task);
}

export type AiChatParams = Omit<OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming, "model" | "stream">;

/** One chat completion on the first usable key for the task; `completion.model` is the model that answered. */
const providerOf = new WeakMap<object, AiProviderId>();

/** The provider that answered a completion from `aiChat`. */
export function completionProvider(completion: object): AiProviderId | undefined {
  return providerOf.get(completion);
}

/**
 * One chat completion on the first usable key for the task; `completion.model` is the model that
 * answered. `preferProvider` keeps a multi-round tool loop on one provider while it has a usable
 * key, since providers can disagree on each other's tool-call history.
 */
export async function aiChat(
  task: "TEXT" | "MEDIA",
  params: AiChatParams,
  opts: { preferProvider?: AiProviderId } = {},
): Promise<OpenAI.Chat.Completions.ChatCompletion> {
  const size = JSON.stringify(params.messages).length + (params.tools ? JSON.stringify(params.tools).length : 0);
  const maxOut = params.max_completion_tokens ?? params.max_tokens ?? null;
  const { value, candidate, estimated } = await runWithAiKeys(
    task,
    (c) => clientFor(c).chat.completions.create({ ...params, model: c.model, stream: false }),
    { preferProvider: opts.preferProvider, size, maxOut },
  );
  learnCharsPerToken(candidate.provider, size, value.usage?.prompt_tokens);
  if (value.usage?.total_tokens) correctTokens(candidate, estimated, value.usage.total_tokens);
  value.model = candidate.model;
  providerOf.set(value, candidate.provider);
  return value;
}

function httpError(status: number, body: string): Error & { status: number } {
  return Object.assign(new Error(`${status} ${body.slice(0, 600)}`), { status });
}

const TRANSCRIBE_PROMPT =
  "Transcribe this customer voice message verbatim in its original language (Bangla, Banglish, or English). Return ONLY the transcribed text with no quotes or extra commentary.";

/** Voice message to text, on the first key that can do it (Gemini native audio, or a Whisper endpoint). */
export async function aiTranscribe(buf: Buffer, ext: string, mime: string): Promise<string | null> {
  const { value } = await runWithAiKeys("AUDIO", async (c) => {
    const info = AI_PROVIDERS[c.provider];
    if (info.audio === "gemini") {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(c.model)}:generateContent?key=${encodeURIComponent(c.apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(25_000),
          body: JSON.stringify({
            contents: [{ parts: [{ text: TRANSCRIBE_PROMPT }, { inlineData: { mimeType: mime, data: buf.toString("base64") } }] }],
          }),
        },
      );
      if (!res.ok) throw httpError(res.status, await res.text().catch(() => ""));
      const json = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
      return json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim() ?? "";
    }
    const file = await toFile(buf, `voice.${ext}`, { type: mime });
    const result = await clientFor(c).audio.transcriptions.create({
      model: info.whisperModel ?? "whisper-1",
      file,
      prompt: "বাংলা, Banglish, and English e-commerce customer voice message.",
    });
    return result.text?.trim() ?? "";
  });
  return value || null;
}

/** Model name to show when no call has been made yet. */
export function defaultAiModelLabel(): string {
  return env.aiProvider === "gemini" ? env.geminiModel : env.openaiModel;
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

/** Sends a tiny request with one stored key (even a disabled one) and updates its status. */
export async function testAiKey(id: string): Promise<{ ok: boolean; message: string }> {
  const row = await prisma.aiProviderKey.findUnique({ where: { id } });
  if (!row || !isAiProviderId(row.provider)) return { ok: false, message: "Key not found" };
  const apiKey = decryptApiKey(row.encryptedKey);
  if (!apiKey) return { ok: false, message: "Stored key could not be decrypted. Enter the key again." };
  const c: Candidate = {
    ref: row.id,
    dbId: row.id,
    label: row.label,
    provider: row.provider,
    model: resolveModel(row.provider, row.model),
    baseURL: resolveBaseUrl(row.provider, row.baseUrl),
    apiKey,
  };
  try {
    await clientFor(c).chat.completions.create({
      model: c.model,
      messages: [{ role: "user", content: "Reply with the single word OK." }],
      max_tokens: 20,
      stream: false,
    });
    await prisma.aiProviderKey.update({ where: { id }, data: { status: "ACTIVE", limitedUntil: null, lastError: null, lastErrorAt: null } });
    invalidateAiKeyCache();
    return { ok: true, message: `OK · ${c.model}` };
  } catch (err) {
    const f = classifyAiError(err);
    if (f.kind === "limit") await markLimited(c, f.until, f.reason);
    else if (f.kind === "invalid") await markInvalid(c, f.reason);
    else await recordRequestError(c, f.reason);
    invalidateAiKeyCache();
    return { ok: false, message: f.reason.slice(0, 200) };
  }
}

/** Models that are not for chat (embeddings, speech, images...); hidden from the model picker. */
const NON_CHAT_MODEL = /embed|tts|whisper|transcri|audio|speech|imagen|image|veo|dall-e|moderation|guard|realtime|aqa|lyria|computer-use|davinci|babbage/i;

/**
 * Asks the provider which models this key can use (GET /models), so the admin picks a real name.
 * Uses the key being typed, or the stored key of `id` when editing without a new key.
 */
export async function listProviderModels(input: {
  provider: AiProviderId;
  apiKey?: string;
  id?: string;
  baseUrl?: string;
}): Promise<{ ok: true; models: string[] } | { ok: false; message: string }> {
  let apiKey = input.apiKey?.trim() || null;
  let baseUrl = input.baseUrl?.trim() || null;
  if (!apiKey && input.id) {
    const row = await prisma.aiProviderKey.findUnique({ where: { id: input.id }, select: { encryptedKey: true, provider: true, baseUrl: true } });
    // The stored key only fits the provider it was saved for.
    if (row && row.provider === input.provider) {
      apiKey = decryptApiKey(row.encryptedKey);
      baseUrl ??= row.baseUrl;
    }
  }
  if (!apiKey) return { ok: false, message: "NO_KEY" };
  const resolvedBase = resolveBaseUrl(input.provider, baseUrl);
  if (input.provider === "custom" && !resolvedBase) return { ok: false, message: "NO_BASE_URL" };

  try {
    const client = new OpenAI({ apiKey, baseURL: resolvedBase, timeout: 15_000, maxRetries: 0 });
    const ids: string[] = [];
    for await (const m of client.models.list()) {
      ids.push(m.id.replace(/^models\//, ""));
      if (ids.length >= 1000) break;
    }
    const models = [...new Set(ids)].filter((id) => !NON_CHAT_MODEL.test(id)).sort((a, b) => a.localeCompare(b));
    return { ok: true, models };
  } catch (err) {
    const f = classifyAiError(err);
    return { ok: false, message: f.kind === "invalid" ? "INVALID_KEY" : f.reason.slice(0, 200) };
  }
}

export interface EnvBackupInfo {
  provider: "gemini" | "openai";
  envName: string;
  model: string;
  configured: boolean;
  primary: boolean;
  status: AiKeyStatus;
  limitedUntil: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
  usageCount: number;
  lastUsedAt: string | null;
}

/** The .env keys and their state since the server started. */
export function getEnvBackupStatus(): EnvBackupInfo[] {
  const now = Date.now();
  return (["gemini", "openai"] as const).map((provider) => {
    const s = envState.get(provider);
    const resting = s && !isUsable(s.status, s.limitedUntil, now) ? s.status : "ACTIVE";
    return {
      provider,
      envName: provider === "gemini" ? "GEMINI_API_KEY" : "OPENAI_API_KEY",
      model: resolveModel(provider, null),
      configured: Boolean(provider === "gemini" ? env.geminiApiKey : env.openaiApiKey),
      primary: env.aiProvider === provider,
      status: resting,
      limitedUntil: resting === "LIMITED" && s?.limitedUntil ? new Date(s.limitedUntil).toISOString() : null,
      lastError: s?.lastError ?? null,
      lastErrorAt: s?.lastErrorAt ? new Date(s.lastErrorAt).toISOString() : null,
      usageCount: s?.usageCount ?? 0,
      lastUsedAt: s?.lastUsedAt ? new Date(s.lastUsedAt).toISOString() : null,
    };
  });
}

export function resetEnvKeyState(provider: "gemini" | "openai"): void {
  envState.delete(provider);
}

/** Uses not yet written to the database (they are written every 20 seconds). */
export function pendingAiKeyUsage(id: string): number {
  return pendingUsage.get(id)?.count ?? 0;
}

export interface AiKeyPoolSummary {
  total: number;
  enabled: number;
  active: number;
  limited: number;
  invalid: number;
  textReady: number;
  mediaReady: number;
  envConfigured: boolean;
}

export async function getAiKeyPoolSummary(): Promise<AiKeyPoolSummary> {
  const rows = await prisma.aiProviderKey.findMany({
    select: { enabled: true, status: true, limitedUntil: true, purpose: true, provider: true },
  });
  const now = Date.now();
  let enabled = 0, active = 0, limited = 0, invalid = 0, textReady = 0, mediaReady = 0;
  for (const r of rows) {
    if (!r.enabled) continue;
    enabled++;
    const usable = isUsable(r.status, r.limitedUntil?.getTime() ?? null, now);
    if (r.status === "INVALID") invalid++;
    else if (usable) active++;
    else limited++;
    if (!usable || !isAiProviderId(r.provider)) continue;
    if (r.purpose !== "MEDIA") textReady++;
    if (r.purpose !== "TEXT" && canDo(r.provider, "MEDIA")) mediaReady++;
  }
  return {
    total: rows.length,
    enabled,
    active,
    limited,
    invalid,
    textReady,
    mediaReady,
    envConfigured: Boolean(env.geminiApiKey || env.openaiApiKey),
  };
}
