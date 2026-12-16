import { canEditModule } from "@/lib/permissions";
import { Suspense } from "react";
import { CheckCircle2, MessagesSquare, Plug, Radio, Sparkles, Trash2 } from "lucide-react";
import { getMetaPickPages, readPendingInstagram, requireModule } from "@/lib/auth";
import { InstagramCreditConfirm } from "@/components/merchant/instagram-credit-confirm";
import { pageBonusRisk, pageKey, pagesClaimedElsewhere, pagesConnectedElsewhere, type PageRef } from "@/lib/free-credits";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { fetchInstagramProfilePicture, type MetaManagedPage } from "@/lib/meta";
import { getI18n } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { formatNumber } from "@/lib/utils";
import { deleteChannelAction, verifyChannelTokenAction } from "@/server/actions/channels";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { ActionButton } from "@/components/shared/action-button";
import { ChannelBadge } from "@/components/shared/status-badges";
import { EmptyState } from "@/components/shared/empty-state";
import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { MetaPagePicker } from "@/components/merchant/meta-page-picker";
import { ChannelsToast } from "@/components/merchant/channels-toast";
import { ChannelActiveSwitch } from "@/components/merchant/channel-active-switch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Channels" };

export default async function ChannelsPage() {
  const { user, workspace, access } = await requireModule("channels");
  const canEdit = canEditModule(access, "channels");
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
  // One page = one business. Pages held by a business being deleted are released on connect, so they don't count.
  const pickRefs: PageRef[] = (pendingPages ?? []).flatMap((p) => [
    { type: "MESSENGER" as const, externalId: p.id },
    ...(p.instagram ? [{ type: "INSTAGRAM" as const, externalId: p.instagram.id }] : []),
  ]);
  const [elsewhere, claimedElsewhere] = pickRefs.length
    ? await Promise.all([pagesConnectedElsewhere(workspace.id, pickRefs), pagesClaimedElsewhere(workspace.id, pickRefs)])
    : [new Set<string>(), new Set<string>()];
  // Only pages that would really connect here can cost credits.
  const connectable = pickRefs.filter((r) => !elsewhere.has(pageKey(r.type, r.externalId)));
  const creditRisk = connectable.length ? await pageBonusRisk(workspace.id, connectable) : 0;
  const costs = (key: string) => creditRisk > 0 && claimedElsewhere.has(key) && !elsewhere.has(key);
  const pendingIg = canEdit ? await readPendingInstagram() : null;
  const igWaiting = pendingIg && pendingIg.workspaceId === workspace.id && pendingIg.userId === user.id ? pendingIg.account : null;
  const igRisk = igWaiting ? await pageBonusRisk(workspace.id, [{ type: "INSTAGRAM", externalId: igWaiting.id }]) : 0;
  const pickablePages = pendingPages?.map((p) => {
    const ig = p.instagram ? pageKey("INSTAGRAM", p.instagram.id) : null;
    return {
      id: p.id,
      name: p.name,
      pictureUrl: p.pictureUrl ?? `https://graph.facebook.com/${p.id}/picture?type=square`,
      alreadyConnected: connectedIds.has(p.id),
      connectedElsewhere: elsewhere.has(pageKey("MESSENGER", p.id)),
      instagramElsewhere: ig ? elsewhere.has(ig) : false,
      costsCredits: costs(pageKey("MESSENGER", p.id)) || (ig ? costs(ig) : false),
      instagram: p.instagram ? { id: p.instagram.id, username: p.instagram.username } : null,
    };
  });

  const webhookUrl = `${env.appUrl}/api/webhooks/meta`;
  const oauthReady = env.metaOAuthEnabled;
  const activeChannels = channels.filter((ch) => ch.isActive).length;
  const totalConversations = channels.reduce((sum, ch) => sum + ch._count.conversations, 0);

  const igPictureEntries = await Promise.all(
    channels
      .filter((ch) => ch.type === "INSTAGRAM" && ch.externalId && ch.accessToken)
      .map(async (ch) => [ch.id, await fetchInstagramProfilePicture(ch.externalId!, ch.accessToken!)] as const),
  );
  const igPictureByChannelId = new Map<string, string | null>(igPictureEntries);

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

      <StatGrid cols={3}>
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
      </StatGrid>

      {igWaiting && (
        <InstagramCreditConfirm
          username={igWaiting.username ? `@${igWaiting.username}` : `Instagram (${igWaiting.id})`}
          creditRisk={igRisk}
          lang={lang}
        />
      )}
      {canEdit && pickablePages && pickablePages.length > 0 && <MetaPagePicker pages={pickablePages} creditRisk={creditRisk} lang={lang} />}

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
              ? "Facebook দিয়ে লগইন করে আপনার পেজ সিলেক্ট করুন—Aialap নিজেই ওয়েবহুক চালু করে উত্তর দেওয়া শুরু করবে।"
              : "Log in with Facebook, pick the Page(s) you manage, and Aialap will automatically subscribe webhooks and start replying."}
          </CardDescription>
          <p className="mt-2 rounded-xl border border-indigo-400/20 bg-indigo-500/10 px-3.5 py-2.5 text-xs text-indigo-200">
            {bn
              ? "Instagram কানেক্ট করতে চাইলে কানেক্ট করার আগে আপনার Instagram Business অ্যাকাউন্টটি Facebook পেজের সাথে (Meta Business Suite থেকে) লিঙ্ক করে নিন—তাহলে Facebook দিয়ে কানেক্ট করলেই দুটি একসাথে কানেক্ট হয়ে যাবে।"
              : "To connect Instagram, link your Instagram Business account to your Facebook Page first in Meta Business Suite — connecting with Facebook will then connect both together."}
          </p>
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
            {!canEdit ? (
              <p className="text-sm text-muted-foreground">
                {bn ? "আপনার শুধু দেখার অনুমতি আছে, তাই নতুন চ্যানেল কানেক্ট করা যাবে না।" : "You have view-only access, so you can't connect channels."}
              </p>
            ) : oauthReady ? (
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
                  <Avatar className="h-10 w-10 rounded-xl border border-white/10">
                    {ch.externalId && ch.type === "MESSENGER" && (
                      <AvatarImage
                        src={`https://graph.facebook.com/${env.metaGraphVersion}/${ch.externalId}/picture?type=normal`}
                        alt={ch.name}
                        referrerPolicy="no-referrer"
                      />
                    )}
                    {ch.type === "INSTAGRAM" && igPictureByChannelId.get(ch.id) && (
                      <AvatarImage
                        src={igPictureByChannelId.get(ch.id)!}
                        alt={ch.name}
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <AvatarFallback
                      className={`rounded-xl ${
                        ch.type === "INSTAGRAM"
                          ? "bg-fuchsia-500/15 text-fuchsia-300"
                          : "bg-sky-500/15 text-sky-300"
                      }`}
                    >
                      {ch.type === "INSTAGRAM" ? <InstagramIcon className="h-5 w-5" /> : <FacebookIcon className="h-5 w-5" />}
                    </AvatarFallback>
                  </Avatar>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-white">{ch.name}</span>
                      <ChannelBadge type={ch.type} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {ch.externalId ? `ID ${ch.externalId} · ` : ""}
                      {localDigits(formatNumber(ch._count.conversations), lang)} {c.conversations}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <ChannelActiveSwitch id={ch.id} name={ch.name} isActive={ch.isActive} lang={lang} readOnly={!canEdit} />
                  {canEdit && (
                    <>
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
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
