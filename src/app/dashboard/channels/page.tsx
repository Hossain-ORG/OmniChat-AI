import { Suspense } from "react";
import { CheckCircle2, ChevronDown, MessagesSquare, Plug, Radio, Sparkles, Trash2, Webhook } from "lucide-react";
import { getMetaPickPages, requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import type { MetaManagedPage } from "@/lib/meta";
import { getI18n } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { formatNumber } from "@/lib/utils";
import { deleteChannelAction, verifyChannelTokenAction } from "@/server/actions/channels";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { CopyButton } from "@/components/shared/copy-button";
import { ActionButton } from "@/components/shared/action-button";
import { ChannelBadge } from "@/components/shared/status-badges";
import { EmptyState } from "@/components/shared/empty-state";
import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { MetaChannelForm } from "@/components/merchant/meta-channel-form";
import { MetaPagePicker } from "@/components/merchant/meta-page-picker";
import { ChannelsToast } from "@/components/merchant/channels-toast";
import { ChannelActiveSwitch } from "@/components/merchant/channel-active-switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

export const metadata = { title: "Channels" };

export default async function ChannelsPage() {
  const { workspace } = await requireWorkspace();
  const { lang, t } = await getI18n();
  const c = t.channels;

  const [channels, pendingPages] = await Promise.all([
    prisma.channel.findMany({
      where: { workspaceId: workspace.id, type: { in: ["MESSENGER", "INSTAGRAM"] } },
      orderBy: { createdAt: "asc" },
      include: { _count: { select: { conversations: true } } },
    }),
    getMetaPickPages<MetaManagedPage[]>(),
  ]);
  const connectedIds = new Set(channels.map((ch) => ch.externalId).filter(Boolean));
  const pickablePages = pendingPages?.map((p) => ({
    id: p.id,
    name: p.name,
    pictureUrl: p.pictureUrl,
    alreadyConnected: connectedIds.has(p.id),
    instagram: p.instagram ? { id: p.instagram.id, username: p.instagram.username } : null,
  }));

  const webhookUrl = `${env.appUrl}/api/webhooks/meta`;
  const oauthReady = env.metaOAuthEnabled;
  const activeChannels = channels.filter((ch) => ch.isActive).length;
  const totalConversations = channels.reduce((sum, ch) => sum + ch._count.conversations, 0);

  return (
    <div className="animate-fade-up space-y-5">
      <Suspense>
        <ChannelsToast />
      </Suspense>

      <PageHeader
        eyebrow={c.eyebrow}
        title="Connect Facebook & Instagram"
        description="Connect your Facebook Page and linked Instagram Business account in 1 click — no tokens or webhooks needed."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Connected channels" value={localDigits(formatNumber(channels.length), lang)} hint="Pages & Instagram" icon={<Plug />} tone="brand" />
        <StatCard label="Active bots" value={localDigits(formatNumber(activeChannels), lang)} hint="Auto-replying live" icon={<Radio />} tone="emerald" />
        <StatCard label="Channel chats" value={localDigits(formatNumber(totalConversations), lang)} hint="Conversations handled" icon={<MessagesSquare />} tone="violet" />
      </div>

      {pickablePages && pickablePages.length > 0 && <MetaPagePicker pages={pickablePages} />}

      {/* Hero 1-Click OAuth Connect Card */}
      <Card className="border-indigo-500/30 bg-gradient-to-br from-indigo-500/15 via-card to-card">
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="brand">
              <Sparkles className="h-3.5 w-3.5" /> Zero-Setup OAuth
            </Badge>
          </div>
          <CardTitle className="mt-2 text-xl text-white">Connect Facebook Page &amp; Instagram in 1 Click</CardTitle>
          <CardDescription>
            Log in with Facebook, pick the Page(s) you manage, and OmniChat AI will automatically subscribe webhooks and start replying.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <ol className="space-y-2 text-sm text-slate-200" lang="bn">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>১. আপনার Facebook পেজ ও Instagram অ্যাকাউন্ট সিলেক্ট করুন।</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>২. পারমিশন অ্যালাউ করুন—বট অটোমেটিক চালু হয়ে যাবে।</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>৩. কোনো কোড, টোকেন বা Webhook সেট করার প্রয়োজন নেই।</span>
            </li>
          </ol>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {oauthReady ? (
              <Button asChild size="lg" className="bg-[#1877F2] text-white hover:bg-[#166FE5]">
                <a href="/api/meta/connect">
                  <FacebookIcon className="h-5 w-5" /> Continue with Facebook
                </a>
              </Button>
            ) : (
              <div className="space-y-2">
                <Button size="lg" disabled className="bg-[#1877F2] text-white">
                  <FacebookIcon className="h-5 w-5" /> Continue with Facebook
                </Button>
                <p className="text-xs text-amber-300">
                  Set <code>META_APP_ID</code> and <code>META_APP_SECRET</code> in your <code>.env</code> to enable 1-click Facebook login (or use Developer / Manual Setup below).
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Connected Pages & Instagram Accounts */}
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Connected Pages &amp; Instagram Accounts ({localDigits(channels.length, lang)})</CardTitle>
          <CardDescription>Pause, test, or disconnect any connected Facebook Page or Instagram account.</CardDescription>
        </CardHeader>
        {channels.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={<Plug />}
              title="No Facebook or Instagram channels connected yet"
              description="Click 'Continue with Facebook' above to connect your Page and Instagram in 1 click."
            />
          </CardContent>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {channels.map((ch) => (
              <div key={ch.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                <div className="flex items-center gap-3.5">
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                      ch.type === "INSTAGRAM"
                        ? "border-fuchsia-500/30 bg-fuchsia-500/15 text-fuchsia-300"
                        : "border-sky-500/30 bg-sky-500/15 text-sky-300"
                    }`}
                  >
                    {ch.type === "INSTAGRAM" ? <InstagramIcon className="h-5 w-5" /> : <FacebookIcon className="h-5 w-5" />}
                  </span>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-white">{ch.name}</span>
                      <ChannelBadge type={ch.type} />
                      <Badge variant={ch.isActive ? "success" : "muted"}>{ch.isActive ? c.active : c.off}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {ch.externalId ? `ID ${ch.externalId} · ` : ""}
                      {localDigits(formatNumber(ch._count.conversations), lang)} {c.conversations}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <ChannelActiveSwitch id={ch.id} name={ch.name} isActive={ch.isActive} />
                  <ActionButton action={verifyChannelTokenAction} payload={{ id: ch.id }} variant="outline" size="sm">
                    {c.test}
                  </ActionButton>
                  <ActionButton
                    action={deleteChannelAction}
                    payload={{ id: ch.id }}
                    variant="ghost"
                    size="sm"
                    className="text-red-400 hover:bg-red-500/10 hover:text-red-300"
                    confirm={{
                      title: `Disconnect ${ch.name}?`,
                      description: "Its conversations and message history will be deleted. Orders are kept.",
                      confirmLabel: "Disconnect",
                      destructive: true,
                    }}
                  >
                    <Trash2 className="h-4 w-4" /> Disconnect
                  </ActionButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Collapsible Developer / Manual Setup Fallback */}
      <details className="rounded-xl border border-white/10 bg-card/60">
        <summary className="flex cursor-pointer items-center justify-between px-5 py-4 text-sm font-medium text-slate-300 hover:text-white">
          <span>Developer / Manual Setup (Advanced)</span>
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        </summary>
        <div className="border-t border-white/10 p-5">
          <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <h3 className="mb-1 text-sm font-semibold text-white">Manual Page ID &amp; Access Token</h3>
              <p className="mb-4 text-xs text-muted-foreground">
                For developers testing with a custom Graph API Explorer token.
              </p>
              <MetaChannelForm />
            </div>
            <div className="space-y-4 rounded-xl border border-white/10 bg-black/20 p-4 text-sm">
              <div className="flex items-center gap-2 font-medium text-white">
                <Webhook className="h-4 w-4 text-indigo-400" /> Global Webhook Endpoint
              </div>
              <div className="flex items-center gap-2">
                <code className="block flex-1 truncate rounded-md bg-black/40 px-2 py-1.5 font-mono text-xs text-emerald-300">
                  {webhookUrl}
                </code>
                <CopyButton value={webhookUrl} label="Copy" />
              </div>
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-slate-300">{c.verify}</span>
                <Badge variant={env.metaVerifyToken ? "success" : "destructive"}>
                  {env.metaVerifyToken ? c.configured : c.missing}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-slate-300">{c.signature}</span>
                <Badge variant={env.metaAppSecret ? "success" : "warning"}>
                  {env.metaAppSecret ? c.enabled : c.disabled}
                </Badge>
              </div>
              <Separator />
              <p className="text-xs leading-relaxed text-slate-400">
                OAuth Redirect URI: <code className="text-slate-200">{env.metaRedirectUri}</code>
              </p>
            </div>
          </div>
        </div>
      </details>
    </div>
  );
}
