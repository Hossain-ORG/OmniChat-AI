import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { getAiKeyPoolSummary, type AiKeyPoolSummary } from "@/lib/ai-keys";

export interface DatabaseHealth {
  ok: boolean;
  usedBytes: number;
  limitBytes: number;
  usedPercent: number;
  error?: string;
}

export interface CloudinaryHealth {
  ok: boolean;
  configured: boolean;
  plan?: string;
  storageUsedBytes?: number;
  storageLimitBytes?: number;
  storageUsedPercent?: number;
  creditsUsed?: number;
  creditsLimit?: number;
  creditsUsedPercent?: number;
  bandwidthUsedBytes?: number;
  error?: string;
}

export interface AiProviderHealth {
  provider: "gemini" | "openai";
  model: string;
  configured: boolean;
  replies24h: number;
  replies30d: number;
  budgetUsd: number | null;
  estimatedSpentUsd: number;
  remainingUsd: number | null;
  usedPercent: number | null;
  billingUrl: string;
  /** Keys added in Super Admin → AI keys. */
  keys: AiKeyPoolSummary;
}

export interface SystemHealthSnapshot {
  database: DatabaseHealth;
  cloudinary: CloudinaryHealth;
  ai: AiProviderHealth;
}

async function fetchDatabaseHealth(): Promise<DatabaseHealth> {
  const limitMb = Math.max(64, Number.parseInt(process.env.DB_STORAGE_LIMIT_MB ?? "512", 10) || 512);
  const limitBytes = limitMb * 1024 * 1024;
  try {
    const rows = await prisma.$queryRaw<Array<{ size_bytes: bigint }>>`
      SELECT pg_database_size(current_database())::bigint AS size_bytes
    `;
    const usedBytes = Number(rows[0]?.size_bytes ?? 0);
    const usedPercent = Math.min(100, Math.round((usedBytes / limitBytes) * 1000) / 10);
    return { ok: true, usedBytes, limitBytes, usedPercent };
  } catch (err) {
    return {
      ok: false,
      usedBytes: 0,
      limitBytes,
      usedPercent: 0,
      error: err instanceof Error ? err.message : "Failed to query DB size",
    };
  }
}

async function fetchCloudinaryHealth(): Promise<CloudinaryHealth> {
  if (!env.cloudinaryCloudName || !env.cloudinaryApiKey || !env.cloudinaryApiSecret) {
    return { ok: false, configured: false, error: "Cloudinary credentials not configured" };
  }

  try {
    const auth = Buffer.from(`${env.cloudinaryApiKey}:${env.cloudinaryApiSecret}`).toString("base64");
    const res = await fetch(`https://api.cloudinary.com/v1_1/${env.cloudinaryCloudName}/usage`, {
      headers: { Authorization: `Basic ${auth}` },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return { ok: false, configured: true, error: `HTTP ${res.status}` };
    }

    const data = (await res.json()) as {
      plan?: string;
      storage?: { usage?: number; limit?: number; used_percent?: number };
      credits?: { usage?: number; limit?: number; used_percent?: number };
      bandwidth?: { usage?: number };
    };

    return {
      ok: true,
      configured: true,
      plan: data.plan ?? "Free",
      storageUsedBytes: data.storage?.usage ?? 0,
      storageLimitBytes: data.storage?.limit ?? 0,
      storageUsedPercent: data.storage?.used_percent ?? 0,
      creditsUsed: data.credits?.usage ?? 0,
      creditsLimit: data.credits?.limit ?? 0,
      creditsUsedPercent: data.credits?.used_percent ?? 0,
      bandwidthUsedBytes: data.bandwidth?.usage ?? 0,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      error: err instanceof Error ? err.message : "Cloudinary usage fetch failed",
    };
  }
}

export async function getSystemHealthSnapshot(): Promise<SystemHealthSnapshot> {
  const now = Date.now();
  const since24h = new Date(now - 24 * 60 * 60 * 1000);
  const since30d = new Date(now - 30 * 24 * 60 * 60 * 1000);

  const [database, cloudinary, replies24h, replies30d, usageSum, billingSetting, keys] = await Promise.all([
    fetchDatabaseHealth(),
    fetchCloudinaryHealth(),
    prisma.message.count({ where: { role: "AI", createdAt: { gte: since24h } } }),
    prisma.message.count({ where: { role: "AI", createdAt: { gte: since30d } } }),
    prisma.creditTransaction.aggregate({ where: { type: "USAGE" }, _sum: { amount: true } }),
    prisma.platformBillingSetting.findUnique({ where: { id: "default" }, select: { aiBudgetUsd: true } }),
    getAiKeyPoolSummary(),
  ]);

  const provider = env.aiProvider;
  const model = provider === "gemini" ? env.geminiModel : env.openaiModel;
  const configured = keys.active > 0 || keys.envConfigured;
  const billingUrl =
    provider === "gemini"
      ? "https://aistudio.google.com/usage"
      : "https://platform.openai.com/settings/organization/billing/overview";

  const totalCreditsUsed = Math.abs(usageSum._sum.amount ?? 0);
  // Approx $0.0005 per credit unit across text/image/voice calls
  const estimatedSpentUsd = Math.round(totalCreditsUsed * 0.0005 * 1000) / 1000;
  const budgetUsd = billingSetting?.aiBudgetUsd ?? null;
  const remainingUsd = budgetUsd !== null ? Math.max(0, Math.round((budgetUsd - estimatedSpentUsd) * 100) / 100) : null;
  const usedPercent =
    budgetUsd !== null && budgetUsd > 0 ? Math.min(100, Math.round((estimatedSpentUsd / budgetUsd) * 1000) / 10) : null;

  return {
    database,
    cloudinary,
    ai: {
      provider,
      model,
      configured,
      replies24h,
      replies30d,
      budgetUsd,
      estimatedSpentUsd,
      remainingUsd,
      usedPercent,
      billingUrl,
      keys,
    },
  };
}
