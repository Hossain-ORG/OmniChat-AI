import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { localDigits } from "@/lib/i18n";
import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { CopyButton } from "@/components/shared/copy-button";

interface Step {
  title: string;
  body: ReactNode;
}

const C = ({ children }: { children: ReactNode }) => <code className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[11.5px] text-[#9cc8ff]">{children}</code>;

const A = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-[#7db4ff] underline-offset-2 hover:underline">
    {children} <ExternalLink className="h-3 w-3" />
  </a>
);

function messengerSteps(lang: Lang, webhookUrl: string): Step[] {
  const bn = lang === "bn";
  return [
    {
      title: bn ? "Meta App তৈরি করুন" : "Create a Meta app",
      body: bn ? (
        <>
          <A href="https://developers.facebook.com/apps">developers.facebook.com/apps</A> → <b>Create App</b> → use case <b>“Other”</b> → type <b>Business</b>। App খোলার পর <b>Add product</b> থেকে <b>Messenger</b> ও <b>Webhooks</b> যোগ করুন।
        </>
      ) : (
        <>
          Go to <A href="https://developers.facebook.com/apps">developers.facebook.com/apps</A> → <b>Create App</b> → use case <b>“Other”</b> → type <b>Business</b>. Inside the app, use <b>Add product</b> to add <b>Messenger</b> and <b>Webhooks</b>.
        </>
      ),
    },
    {
      title: bn ? "Page access token নিন" : "Get a Page access token",
      body: bn ? (
        <>
          <A href="https://developers.facebook.com/tools/explorer">Graph API Explorer</A>-এ আপনার App সিলেক্ট করুন, নিচের permission গুলো যোগ করুন: <C>pages_show_list</C> <C>pages_messaging</C> <C>pages_manage_metadata</C> <C>pages_read_engagement</C> <C>pages_manage_engagement</C> <C>pages_read_user_content</C>। তারপর <b>Get Page Access Token</b> → আপনার Page বেছে নিন।
          <br />
          টোকেন যেন expire না হয়: <A href="https://developers.facebook.com/tools/debug/accesstoken">Access Token Debugger</A>-এ User token দিয়ে <b>Extend Access Token</b> করুন, তারপর Explorer-এ <C>me/accounts</C> চালালে Page-এর long-lived token পাবেন।
        </>
      ) : (
        <>
          In the <A href="https://developers.facebook.com/tools/explorer">Graph API Explorer</A> pick your app and add these permissions: <C>pages_show_list</C> <C>pages_messaging</C> <C>pages_manage_metadata</C> <C>pages_read_engagement</C> <C>pages_manage_engagement</C> <C>pages_read_user_content</C>. Click <b>Get Page Access Token</b> and choose your Page.
          <br />
          For a token that does not expire: paste the User token into the <A href="https://developers.facebook.com/tools/debug/accesstoken">Access Token Debugger</A> → <b>Extend Access Token</b>, then run <C>me/accounts</C> in the Explorer; the Page’s <C>access_token</C> there is long-lived.
        </>
      ),
    },
    {
      title: bn ? "Page ID খুঁজুন" : "Find your Page ID",
      body: bn ? (
        <>
          Explorer-এ <C>me/accounts</C> রেজাল্টে প্রতিটি Page-এর <C>id</C> দেখাবে। অথবা Facebook Page → <b>About</b> → <b>Page transparency</b>।
        </>
      ) : (
        <>
          The <C>me/accounts</C> result shows each Page’s <C>id</C>. You can also find it on your Page → <b>About</b> → <b>Page transparency</b>.
        </>
      ),
    },
    {
      title: bn ? "Webhook সেট করুন" : "Set up the webhook",
      body: (
        <>
          {bn ? "App → Webhooks → object " : "App → Webhooks → object "}
          <b>Page</b> → <b>Subscribe to this object</b>.
          <span className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-md bg-black/40 px-2 py-1.5 font-mono text-[11.5px] text-emerald-300">{webhookUrl}</code>
            <CopyButton value={webhookUrl} label={bn ? "কপি" : "Copy"} />
          </span>
          <span className="mt-2 block">
            {bn ? "Verify token হিসেবে সার্ভারের " : "Use your server’s "}
            <C>META_VERIFY_TOKEN</C>
            {bn ? " মানটি দিন → Verify and save। তারপর এই field গুলো subscribe করুন: " : " value as the Verify token → Verify and save. Then subscribe these fields: "}
            <C>messages</C> <C>messaging_postbacks</C> <C>feed</C>
            {bn ? " (feed = কমেন্ট অটো-রিপ্লাই)।" : " (feed = comment auto-replies)."}
          </span>
        </>
      ),
    },
    {
      title: bn ? "Page-কে App-এ subscribe করুন" : "Subscribe the Page to your app",
      body: bn ? (
        <>
          Messenger → <b>Messenger API Settings</b> → <b>Webhooks</b> → আপনার Page-এর পাশে <b>Add subscriptions</b> → <C>messages</C>, <C>messaging_postbacks</C>, <C>feed</C> টিক দিন।
        </>
      ) : (
        <>
          Messenger → <b>Messenger API Settings</b> → <b>Webhooks</b> → next to your Page click <b>Add subscriptions</b> and tick <C>messages</C>, <C>messaging_postbacks</C>, <C>feed</C>.
        </>
      ),
    },
    {
      title: bn ? "এখানে কানেক্ট করুন" : "Connect it here",
      body: bn ? (
        <>
          <b>Messenger ও Instagram</b> ট্যাবে Channel = <b>Facebook Messenger</b>, Page ID ও Page token দিয়ে Connect চাপুন। তারপর <b>Connected</b> ট্যাবে <b>কানেকশন টেস্ট</b> করুন এবং Page-এ নিজে একটা মেসেজ/কমেন্ট দিয়ে দেখুন।
        </>
      ) : (
        <>
          In the <b>Messenger & Instagram</b> tab choose <b>Facebook Messenger</b>, paste the Page ID and Page token and click Connect. Then use <b>Test connection</b> in the <b>Connected</b> tab and send your Page a message or comment to try it.
        </>
      ),
    },
    {
      title: bn ? "Live করুন (সবার জন্য)" : "Go live (for all customers)",
      body: bn ? (
        <>
          Development mode-এ শুধু App-এর admin/tester-দের মেসেজ আসে। সব কাস্টমারের জন্য App Review-এ উপরের permission গুলোর <b>Advanced access</b> নিন এবং App-কে <b>Live</b> করুন।
        </>
      ) : (
        <>
          In Development mode only app admins/testers reach the webhook. For real customers request <b>Advanced access</b> for the permissions above in App Review and switch the app to <b>Live</b>.
        </>
      ),
    },
  ];
}

function instagramSteps(lang: Lang): Step[] {
  const bn = lang === "bn";
  return [
    {
      title: bn ? "Professional অ্যাকাউন্ট করুন" : "Switch to a professional account",
      body: bn ? (
        <>
          Instagram অ্যাপ → Settings → <b>Account type and tools</b> → <b>Switch to professional account</b> (Business বা Creator)।
        </>
      ) : (
        <>
          Instagram app → Settings → <b>Account type and tools</b> → <b>Switch to professional account</b> (Business or Creator).
        </>
      ),
    },
    {
      title: bn ? "Facebook Page-এর সাথে লিংক করুন" : "Link it to your Facebook Page",
      body: bn ? (
        <>
          Facebook Page → Settings → <b>Linked accounts</b> → Instagram → <b>Connect</b>। (Meta Business Suite থেকেও করা যায়।)
        </>
      ) : (
        <>
          Facebook Page → Settings → <b>Linked accounts</b> → Instagram → <b>Connect</b> (or do it in Meta Business Suite).
        </>
      ),
    },
    {
      title: bn ? "মেসেজ অ্যাক্সেস চালু করুন" : "Allow access to messages",
      body: bn ? (
        <>
          Instagram অ্যাপ → Settings → <b>Messages and story replies</b> → <b>Message controls</b> → <b>Connected tools</b> → <b>Allow access to messages</b> ON।
        </>
      ) : (
        <>
          Instagram app → Settings → <b>Messages and story replies</b> → <b>Message controls</b> → <b>Connected tools</b> → turn on <b>Allow access to messages</b>.
        </>
      ),
    },
    {
      title: bn ? "Permission ও token" : "Permissions & token",
      body: bn ? (
        <>
          একই Meta App-এ Graph API Explorer থেকে token নিন, Messenger-এর permission-এর সাথে এগুলোও যোগ করুন: <C>instagram_basic</C> <C>instagram_manage_messages</C> <C>instagram_manage_comments</C>। <b>লিংক করা Page-এর</b> Page access token-টাই Instagram-এর জন্য ব্যবহার হবে।
        </>
      ) : (
        <>
          In the same app, generate the token from the Graph API Explorer with the Messenger permissions plus <C>instagram_basic</C> <C>instagram_manage_messages</C> <C>instagram_manage_comments</C>. Instagram uses the <b>linked Page’s</b> access token.
        </>
      ),
    },
    {
      title: bn ? "Instagram account ID নিন" : "Get the Instagram account ID",
      body: bn ? (
        <>
          Explorer-এ চালান: <C>{"{page-id}?fields=instagram_business_account"}</C> — রেজাল্টের <C>instagram_business_account.id</C> হলো আপনার IG account ID (সাধারণত 1784… দিয়ে শুরু)।
        </>
      ) : (
        <>
          Run <C>{"{page-id}?fields=instagram_business_account"}</C> in the Explorer. <C>instagram_business_account.id</C> is your IG account ID (usually starts with 1784…).
        </>
      ),
    },
    {
      title: bn ? "Instagram webhook" : "Instagram webhook",
      body: bn ? (
        <>
          App → Webhooks → object <b>Instagram</b> → একই Callback URL ও Verify token → field subscribe: <C>messages</C> <C>messaging_postbacks</C> <C>comments</C>।
        </>
      ) : (
        <>
          App → Webhooks → object <b>Instagram</b> → same Callback URL and Verify token → subscribe <C>messages</C> <C>messaging_postbacks</C> <C>comments</C>.
        </>
      ),
    },
    {
      title: bn ? "এখানে কানেক্ট করুন" : "Connect it here",
      body: bn ? (
        <>
          Channel = <b>Instagram</b>, ID ঘরে IG account ID, আর token ঘরে লিংক করা Page-এর token দিন → Connect → কানেকশন টেস্ট।
        </>
      ) : (
        <>
          Choose <b>Instagram</b>, put the IG account ID in the ID field and the linked Page’s token in the token field → Connect → Test connection.
        </>
      ),
    },
  ];
}

function StepList({ steps, lang, accent }: { steps: Step[]; lang: Lang; accent: string }) {
  return (
    <ol className="relative space-y-5">
      <span aria-hidden className="absolute bottom-2 left-[15px] top-2 w-px bg-gradient-to-b from-white/15 to-transparent [html.light_&]:from-slate-900/15" />
      {steps.map((s, i) => (
        <li key={s.title} className="relative flex gap-4">
          <span className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white shadow-lg ring-4 ring-[#0c0e16] [html.light_&]:ring-white ${accent}`}>
            {localDigits(i + 1, lang)}
          </span>
          <div className="min-w-0 pt-1">
            <p className="font-semibold text-white">{s.title}</p>
            <div className="mt-1 text-sm leading-relaxed text-slate-400">{s.body}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function ConnectGuide({ lang, webhookUrl }: { lang: Lang; webhookUrl: string }) {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <section className="app-card rounded-2xl border border-white/[0.07] p-6">
        <header className="mb-6 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#0a7cff] to-[#9b1cff] text-white shadow-lg">
            <FacebookIcon className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-lg font-semibold text-white">Facebook Messenger</h3>
            <p className="text-xs text-slate-400">{lang === "bn" ? "ইনবক্স মেসেজ + পোস্টের কমেন্ট" : "Inbox messages + post comments"}</p>
          </div>
        </header>
        <StepList steps={messengerSteps(lang, webhookUrl)} lang={lang} accent="from-[#0a7cff] to-[#9b1cff]" />
      </section>
      <section className="app-card rounded-2xl border border-white/[0.07] p-6">
        <header className="mb-6 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff4f8b] via-[#d946ef] to-[#ffb547] text-white shadow-lg">
            <InstagramIcon className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-lg font-semibold text-white">Instagram</h3>
            <p className="text-xs text-slate-400">{lang === "bn" ? "DM + পোস্ট/রিলের কমেন্ট" : "DMs + post/reel comments"}</p>
          </div>
        </header>
        <StepList steps={instagramSteps(lang)} lang={lang} accent="from-[#ff4f8b] to-[#ffb547]" />
      </section>
    </div>
  );
}
