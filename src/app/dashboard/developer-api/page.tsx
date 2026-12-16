import { canEditModule } from "@/lib/permissions";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireModule } from "@/lib/auth";
import { env } from "@/lib/env";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/shared/page-header";
import { DeveloperApiClient } from "@/components/merchant/developer-api-client";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Developer API", "ডেভেলপার API");

export default async function DeveloperApiPage() {
  const [{ workspace, access }, { lang }, hdrs] = await Promise.all([requireModule("developer"), getI18n(), headers()]);
  if (workspace.businessType === "CONTENT_CREATOR") {
    redirect("/dashboard");
  }

  const bn = lang === "bn";
  const host = hdrs.get("x-forwarded-host") ?? hdrs.get("host");
  const proto = hdrs.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  const baseUrl = host ? `${proto}://${host}` : env.appUrl;

  const [keys, syncedProducts, syncedServices] = await Promise.all([
    prisma.workspaceApiKey.findMany({
      where: { workspaceId: workspace.id },
      orderBy: [{ revokedAt: "asc" }, { createdAt: "desc" }],
      take: 20,
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        lastUsedAt: true,
        revokedAt: true,
        createdAt: true,
      },
    }),
    prisma.product.count({ where: { workspaceId: workspace.id, externalId: { not: null } } }),
    prisma.service.count({ where: { workspaceId: workspace.id, externalId: { not: null } } }),
  ]);

  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow={bn ? "ইন্টিগ্রেশন" : "Integration"}
        title={bn ? "ডেভেলপার API" : "Developer API"}
        description={
          bn
            ? "আপনার নিজস্ব ওয়েবসাইট থেকে সরাসরি প্রোডাক্ট ও সার্ভিস অটো-সিঙ্ক করার জন্য API Key ও গাইড।"
            : "API keys and integration guide to automatically sync products and services from your website."
        }
      />

      <DeveloperApiClient
        readOnly={!canEditModule(access, "developer")}
        lang={lang}
        baseUrl={baseUrl}
        publicKey={workspace.publicKey}
        workspaceName={workspace.name}
        businessType={workspace.businessType}
        keys={keys.map((k) => ({
          id: k.id,
          name: k.name,
          keyPrefix: k.keyPrefix,
          lastUsedAt: k.lastUsedAt ? k.lastUsedAt.toISOString() : null,
          revokedAt: k.revokedAt ? k.revokedAt.toISOString() : null,
          createdAt: k.createdAt.toISOString(),
        }))}
        syncedProducts={syncedProducts}
        syncedServices={syncedServices}
      />
    </div>
  );
}
