import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getLang, pageTitle } from "@/lib/i18n-server";
import { getEnvBackupStatus, keyUsageNow, pendingAiKeyUsage } from "@/lib/ai-keys";
import { AI_PROVIDER_IDS, isAiProviderId } from "@/lib/ai-providers";
import { env } from "@/lib/env";
import { AiKeysManager, type AdminAiKeyItem } from "@/components/admin/ai-keys-manager";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("AI keys", "AI key");

export default async function AdminAiKeysPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireSuperAdmin();
  const [rows, lang, params] = await Promise.all([
    prisma.aiProviderKey.findMany({
      orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
      // Never send the stored key to the browser.
      omit: { encryptedKey: true },
    }),
    getLang(),
    searchParams,
  ]);
  const now = Date.now();

  const all: AdminAiKeyItem[] = rows
    .filter((r) => isAiProviderId(r.provider))
    .map((r) => {
      // A LIMITED key whose rest is over is used again on the next call.
      const resting = r.status === "LIMITED" && r.limitedUntil && r.limitedUntil.getTime() > now;
      return {
        id: r.id,
        label: r.label,
        accountEmail: r.accountEmail,
        provider: r.provider as AdminAiKeyItem["provider"],
        model: r.model,
        baseUrl: r.baseUrl,
        purpose: r.purpose,
        priority: r.priority,
        keyHint: r.keyHint,
        enabled: r.enabled,
        status: r.status === "LIMITED" && !resting ? "ACTIVE" : r.status,
        limitedUntil: resting ? r.limitedUntil!.toISOString() : null,
        lastError: r.lastError,
        lastErrorAt: r.lastErrorAt?.toISOString() ?? null,
        lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
        usageCount: r.usageCount + pendingAiKeyUsage(r.id),
        createdAt: r.createdAt.toISOString(),
        limits: { rpm: r.rpmLimit, rpd: r.rpdLimit, tpm: r.tpmLimit, tpd: r.tpdLimit },
        now: keyUsageNow(r.id, r.provider, { dayKey: r.dayKey, dayRequests: r.dayRequests, dayTokens: r.dayTokens }),
      };
    });

  // Few keys at most, so the filters run here rather than in the query.
  const q = (params.q ?? "").trim().toLowerCase().slice(0, 100);
  const provider = params.provider ?? "";
  const purpose = (params.purpose ?? "").toUpperCase();
  const status = params.status ?? "";
  const keys = all.filter((k) => {
    if (q && ![k.label, k.accountEmail ?? "", k.model ?? "", k.keyHint].some((v) => v.toLowerCase().includes(q))) return false;
    if (provider && k.provider !== provider) return false;
    if (purpose && k.purpose !== purpose) return false;
    if (status === "OFF") return !k.enabled;
    if (status) return k.enabled && k.status === status;
    return true;
  });

  const enabled = all.filter((k) => k.enabled);
  return (
    <div className="animate-fade-up">
      <AiKeysManager
        keys={keys}
        stats={{
          total: all.length,
          active: enabled.filter((k) => k.status === "ACTIVE").length,
          limited: enabled.filter((k) => k.status === "LIMITED").length,
          invalid: enabled.filter((k) => k.status === "INVALID").length,
        }}
        maxPriority={all.length ? Math.max(...all.map((k) => k.priority)) : null}
        providersInUse={AI_PROVIDER_IDS.filter((id) => all.some((k) => k.provider === id))}
        envKeys={getEnvBackupStatus()}
        defaults={{ gemini: env.geminiModel, openai: env.openaiModel }}
        lang={lang}
      />
    </div>
  );
}
