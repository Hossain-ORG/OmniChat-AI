import { BookOpen, Coins, Link2, Plug, Trash2, Webhook } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { totalCredits } from "@/lib/credits";
import { getI18n } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { formatNumber } from "@/lib/utils";
import { addTestCreditsAction, deleteChannelAction, toggleChannelAction, verifyChannelTokenAction } from "@/server/actions/channels";
import { PageHeader } from "@/components/shared/page-header";
import { CopyButton } from "@/components/shared/copy-button";
import { ActionButton } from "@/components/shared/action-button";
import { ChannelBadge } from "@/components/shared/status-badges";
import { EmptyState } from "@/components/shared/empty-state";
import { FacebookIcon } from "@/components/shared/brand-icons";
import { MetaChannelForm } from "@/components/merchant/meta-channel-form";
import { ConnectGuide } from "@/components/merchant/connect-guide";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";

export const metadata = { title: "Channels" };

export default async function ChannelsPage() {
  const { workspace } = await requireWorkspace();
  const { lang, t } = await getI18n();
  const c = t.channels;
  // The website widget is hidden for now: only Meta channels are listed.
  const channels = await prisma.channel.findMany({
    where: { workspaceId: workspace.id, type: { in: ["MESSENGER", "INSTAGRAM"] } },
    orderBy: { createdAt: "asc" },
    include: { _count: { select: { conversations: true } } },
  });

  const webhookUrl = `${env.appUrl}/api/webhooks/meta`;

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow={c.eyebrow} title={c.title} description={c.sub} />

      <Tabs defaultValue={channels.length === 0 ? "guide" : "meta"}>
        <TabsList>
          <TabsTrigger value="meta">
            <FacebookIcon /> {c.tabConnect}
          </TabsTrigger>
          <TabsTrigger value="guide">
            <BookOpen /> {c.tabGuide}
          </TabsTrigger>
          <TabsTrigger value="connected">
            <Link2 /> {c.tabConnected} ({localDigits(channels.length, lang)})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="meta">
          <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
            <Card>
              <CardHeader>
                <CardTitle>{c.connectTitle}</CardTitle>
                <CardDescription>{c.connectSub}</CardDescription>
              </CardHeader>
              <CardContent>
                <MetaChannelForm />
              </CardContent>
            </Card>
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Webhook className="h-4 w-4 text-[#7db4ff]" /> {c.webhook}
                  </CardTitle>
                  <CardDescription>{c.webhookSub}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  <div>
                    <p className="mb-1.5 font-medium text-white">{c.callback}</p>
                    <div className="flex items-center gap-2">
                      <code className="block flex-1 truncate rounded-md bg-black/40 px-2 py-1.5 font-mono text-xs text-emerald-300">{webhookUrl}</code>
                      <CopyButton value={webhookUrl} label="Copy" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-300">{c.verify}</span>
                    <Badge variant={env.metaVerifyToken ? "success" : "destructive"}>{env.metaVerifyToken ? c.configured : c.missing}</Badge>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-300">{c.signature}</span>
                    <Badge variant={env.metaAppSecret ? "success" : "warning"}>{env.metaAppSecret ? c.enabled : c.disabled}</Badge>
                  </div>
                  <Separator />
                  <p className="text-xs leading-relaxed text-slate-400">
                    Page → <code>messages</code>, <code>messaging_postbacks</code>, <code>feed</code> · Instagram → <code>messages</code>, <code>messaging_postbacks</code>,{" "}
                    <code>comments</code>
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2">
                    <Coins className="h-4 w-4 text-amber-400" /> {c.creditsTitle}
                  </CardTitle>
                  <CardDescription>{c.creditsSub}</CardDescription>
                </CardHeader>
                <CardContent className="flex items-center justify-between">
                  <span className="text-3xl font-semibold tabular-nums text-white">{localDigits(formatNumber(totalCredits(workspace)), lang)}</span>
                  {env.allowTestCredits && (
                    <ActionButton action={addTestCreditsAction} payload={undefined}>
                      + {t.bar.addTest}
                    </ActionButton>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="guide">
          <ConnectGuide lang={lang} webhookUrl={webhookUrl} />
        </TabsContent>

        <TabsContent value="connected">
          {channels.length === 0 ? (
            <Card>
              <CardContent className="pt-6">
                <EmptyState icon={<Plug />} title={c.none} description={c.noneBody} />
              </CardContent>
            </Card>
          ) : (
            <Card className="divide-y divide-white/[0.06]">
              {channels.map((ch) => (
                <div key={ch.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <ChannelBadge type={ch.type} />
                      <span className="font-medium text-white">{ch.name}</span>
                      <Badge variant={ch.isActive ? "success" : "muted"}>{ch.isActive ? c.active : c.off}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {ch.externalId ? `ID ${ch.externalId} · ` : ""}
                      {localDigits(formatNumber(ch._count.conversations), lang)} {c.conversations}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <ActionButton action={verifyChannelTokenAction} payload={{ id: ch.id }}>
                      {c.test}
                    </ActionButton>
                    <ActionButton action={toggleChannelAction} payload={{ id: ch.id }} variant="ghost">
                      {ch.isActive ? c.disable : c.enable}
                    </ActionButton>
                    <ActionButton
                      action={deleteChannelAction}
                      payload={{ id: ch.id }}
                      variant="ghost"
                      className="text-red-400 hover:bg-red-500/10 hover:text-red-300"
                      confirm={{ title: `Disconnect ${ch.name}?`, description: "Its conversations and message history will be deleted. Orders are kept.", confirmLabel: "Disconnect", destructive: true }}
                    >
                      <Trash2 /> {c.remove}
                    </ActionButton>
                  </div>
                </div>
              ))}
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
