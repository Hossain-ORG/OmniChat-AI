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
  const bn = lang === "bn";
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
        <ChannelsToast lang={lang} />
      </Suspense>

      <PageHeader
        eyebrow={c.eyebrow}
        title={bn ? "Facebook ও Instagram কানেক্ট করুন" : "Connect Facebook & Instagram"}
        description={
          bn
            ? "মাত্র ১ ক্লিকে আপনার Facebook পেজ ও Instagram অ্যাকাউন্ট কানেক্ট করুন—কোনো টোকেন বা ওয়েবহুকের ঝামেলা নেই।"
            : "Connect your Facebook Page and linked Instagram Business account in 1 click — no tokens or webhooks needed."
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label={bn ? "কানেক্টেড চ্যানেল" : "Connected channels"}
          value={localDigits(formatNumber(channels.length), lang)}
          hint={bn ? "পেজ ও Instagram" : "Pages & Instagram"}
          icon={<Plug />}
          tone="brand"
        />
        <StatCard
          label={bn ? "চালু বট" : "Active bots"}
          value={localDigits(formatNumber(activeChannels), lang)}
          hint={bn ? "লাইভ উত্তর দিচ্ছে" : "Auto-replying live"}
          icon={<Radio />}
          tone="emerald"
        />
        <StatCard
          label={bn ? "চ্যানেল চ্যাট" : "Channel chats"}
          value={localDigits(formatNumber(totalConversations), lang)}
          hint={bn ? "মোট কনভারসেশন" : "Conversations handled"}
          icon={<MessagesSquare />}
          tone="violet"
        />
      </div>

      {pickablePages && pickablePages.length > 0 && <MetaPagePicker pages={pickablePages} lang={lang} />}

      {/* Hero 1-Click OAuth Connect Card */}
      <Card className="border-indigo-500/30 bg-gradient-to-br from-indigo-500/15 via-card to-card">
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="brand">
              <Sparkles className="h-3.5 w-3.5" /> {bn ? "সহজ ১-ক্লিক সেটআপ" : "Zero-Setup OAuth"}
            </Badge>
          </div>
          <CardTitle className="mt-2 text-xl text-white">
            {bn ? "১ ক্লিকে Facebook পেজ ও Instagram কানেক্ট করুন" : "Connect Facebook Page & Instagram in 1 Click"}
          </CardTitle>
          <CardDescription>
            {bn
              ? "Facebook দিয়ে লগইন করে আপনার পেজ সিলেক্ট করুন—OmniChat AI নিজেই ওয়েবহুক চালু করে উত্তর দেওয়া শুরু করবে।"
              : "Log in with Facebook, pick the Page(s) you manage, and OmniChat AI will automatically subscribe webhooks and start replying."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <ol className="space-y-2 text-sm text-slate-200">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                {bn ? "১. আপনার Facebook পেজ ও Instagram অ্যাকাউন্ট সিলেক্ট করুন।" : "1. Select your Facebook Page and Instagram account."}
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                {bn ? "২. পারমিশন অ্যালাউ করুন—বট অটোমেটিক চালু হয়ে যাবে।" : "2. Allow permissions — your AI bot starts automatically."}
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                {bn ? "৩. কোনো কোড, টোকেন বা Webhook সেট করার প্রয়োজন নেই।" : "3. No code, access tokens, or manual webhook setup required."}
              </span>
            </li>
          </ol>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {oauthReady ? (
              <Button asChild size="lg" className="bg-[#1877F2] text-white hover:bg-[#166FE5]">
                <a href="/api/meta/connect">
                  <FacebookIcon className="h-5 w-5" /> {bn ? "Facebook দিয়ে কানেক্ট করুন" : "Continue with Facebook"}
                </a>
              </Button>
            ) : (
              <div className="space-y-2">
                <Button size="lg" disabled className="bg-[#1877F2] text-white">
                  <FacebookIcon className="h-5 w-5" /> {bn ? "Facebook দিয়ে কানেক্ট করুন" : "Continue with Facebook"}
                </Button>
                <p className="text-xs text-amber-300">
                  {bn ? (
                    <>
                      ১-ক্লিক Facebook লগইন চালু করতে <code>.env</code>-এ <code>META_APP_ID</code> ও <code>META_APP_SECRET</code> দিন।
                    </>
                  ) : (
                    <>
                      Set <code>META_APP_ID</code> and <code>META_APP_SECRET</code> in your <code>.env</code> to enable 1-click Facebook login.
                    </>
                  )}
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Connected Pages & Instagram Accounts */}
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>
            {bn
              ? `কানেক্ট করা পেজ ও Instagram অ্যাকাউন্ট (${localDigits(channels.length, lang)})`
              : `Connected Pages & Instagram Accounts (${localDigits(channels.length, lang)})`}
          </CardTitle>
          <CardDescription>
            {bn
              ? "যেকোনো কানেক্ট করা Facebook পেজ বা Instagram অ্যাকাউন্ট চালু/বন্ধ, টেস্ট বা ডিসকানেক্ট করুন।"
              : "Pause, test, or disconnect any connected Facebook Page or Instagram account."}
          </CardDescription>
        </CardHeader>
        {channels.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={<Plug />}
              title={c.none}
              description={
                bn
                  ? "ওপরের বাটনে ক্লিক করে ১ ক্লিকে আপনার Facebook পেজ ও Instagram কানেক্ট করুন।"
                  : "Click 'Continue with Facebook' above to connect your Page and Instagram in 1 click."
              }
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
                  <ChannelActiveSwitch id={ch.id} name={ch.name} isActive={ch.isActive} lang={lang} />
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
                      title: bn ? `${ch.name} ডিসকানেক্ট করবেন?` : `Disconnect ${ch.name}?`,
                      description: bn
                        ? "এই চ্যানেলের কনভারসেশন ও মেসেজ হিস্ট্রি মুছে যাবে। অর্ডারগুলো সংরক্ষিত থাকবে।"
                        : "Its conversations and message history will be deleted. Orders are kept.",
                      confirmLabel: bn ? "ডিসকানেক্ট" : "Disconnect",
                      destructive: true,
                    }}
                  >
                    <Trash2 className="h-4 w-4" /> {c.remove}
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
          <span>{bn ? "ডেভেলপার / ম্যানুয়াল সেটআপ (অ্যাডভান্সড)" : "Developer / Manual Setup (Advanced)"}</span>
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        </summary>
        <div className="border-t border-white/10 p-5">
          <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <h3 className="mb-1 text-sm font-semibold text-white">
                {bn ? "ম্যানুয়াল Page ID ও Access Token" : "Manual Page ID & Access Token"}
              </h3>
              <p className="mb-4 text-xs text-muted-foreground">
                {bn
                  ? "ডেভেলপারদের Graph API Explorer টোকেন দিয়ে ম্যানুয়ালি টেস্টিংয়ের জন্য।"
                  : "For developers testing with a custom Graph API Explorer token."}
              </p>
              <MetaChannelForm />
            </div>
            <div className="space-y-4 rounded-xl border border-white/10 bg-black/20 p-4 text-sm">
              <div className="flex items-center gap-2 font-medium text-white">
                <Webhook className="h-4 w-4 text-indigo-400" /> {bn ? "গ্লোবাল ওয়েবহুক এন্ডপয়েন্ট" : "Global Webhook Endpoint"}
              </div>
              <div className="flex items-center gap-2">
                <code className="block flex-1 truncate rounded-md bg-black/40 px-2 py-1.5 font-mono text-xs text-emerald-300">
                  {webhookUrl}
                </code>
                <CopyButton value={webhookUrl} label={bn ? "কপি" : "Copy"} />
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
