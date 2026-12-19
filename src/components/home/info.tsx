import {
  FacebookIcon,
  WhatsappIcon,
  YoutubeIcon,
} from "@/components/shared/brand-icons";
import { CREDIT_COSTS } from "@/lib/credit-costs";
import { LEGAL_OPERATOR } from "@/lib/legal-operator";
import { cn, waLink } from "@/lib/utils";
import {
  BellRing,
  Check,
  Coins,
  FileCheck2,
  Gift,
  ImageIcon,
  KeyRound,
  LockKeyhole,
  Mail,
  MapPin,
  MessageSquareText,
  Mic,
  Phone,
  ReceiptText,
  RotateCcw,
  Send,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { FaqList } from "./faq-list";
import { Glow, HomeLogo, PrimaryCta, SectionHead, num, tr, type Lang, Words } from "./ui";
import type { HomeViewer } from "./user-menu";

/* ------------------------------------------------------------------ */
/* Compare                                                             */
/* ------------------------------------------------------------------ */

const rows = (lang: Lang): [string, string][] =>
  lang === "en"
    ? [
        ["Customers leave when nobody answers a comment", "Every comment gets a reply by name, with full details in the inbox"],
        ["Understands nothing unless a fixed button is pressed", "Understands questions asked like normal conversation, even with typos"],
        ["Can’t read Banglish", "Understands Bangla, Banglish and English, and replies in all three"],
        ["Answers price questions with just “check your inbox”", "Quotes the real price, stock and size from your catalog"],
        ["Sends customers to a form to order", "Takes name, phone and address in the chat and confirms the order with delivery charge"],
        ["Starts fresh every time and remembers nothing", "Answers with earlier conversations and orders in mind"],
        ["Same canned reply even to complaints", "Calls the team, notes the reason and pauses itself"],
        ["Monthly subscription even when unused", "No subscription: you pay only for replies sent"],
      ]
    : [
        ["কমেন্টে কেউ উত্তর না দিলে গ্রাহক চলে যায়", "প্রতিটা কমেন্টে নাম ধরে উত্তর, সাথে ইনবক্সে পুরো তথ্য"],
        ["নির্দিষ্ট বাটনে চাপ না দিলে কিছুই বোঝে না", "সাধারণ কথাবার্তার মতো প্রশ্ন বোঝে, বানান ভুল হলেও"],
        ["Banglish দেখলে বোঝে না", "বাংলা, Banglish, English: তিনটাই বোঝে, তিনটাতেই উত্তর দেয়"],
        ["দাম জিজ্ঞেস করলে শুধু “ইনবক্স চেক করুন”", "ক্যাটালগ থেকে আসল দাম, স্টক আর সাইজ বলে"],
        ["অর্ডারের জন্য গ্রাহককে ফর্মে পাঠায়", "চ্যাটেই নাম-ফোন-ঠিকানা নিয়ে ডেলিভারি চার্জসহ অর্ডার কনফার্ম করে"],
        ["প্রতিবার নতুন করে শুরু, আগের কিছু জানে না", "আগের কথোপকথন আর অর্ডার দেখে উত্তর দেয়"],
        ["অভিযোগ এলেও একই রেডিমেড উত্তর", "টিমকে ডাকে, কারণ লিখে রাখে, নিজে থেমে যায়"],
        ["ব্যবহার না করলেও মাসে মাসে সাবস্ক্রিপশন", "সাবস্ক্রিপশন নেই, খরচ শুধু পাঠানো উত্তরে"],
      ];

export function Compare({ lang }: { lang: Lang }) {
  const ROWS = rows(lang);
  return (
    <section className="relative py-16 sm:py-20">
      <div className="container">
        <SectionHead
          kicker={tr(lang, "What’s different", "পার্থক্যটা কোথায়")}
          title={tr(lang, "Ordinary bots get stuck,", "সাধারণ বট আটকে যায়,")}
          accent={tr(lang, "Aialap closes the order", "Aialap অর্ডার শেষ করে")}
          align="center"
        />
        <div
          data-reveal
          className="hm-card mx-auto mt-14 max-w-5xl overflow-hidden rounded-3xl"
        >
          <div className="grid grid-cols-2 border-b border-white/[0.07] text-sm font-semibold">
            <p className="px-5 py-4 text-slate-500 sm:px-7">{tr(lang, "Ordinary bot", "সাধারণ বট")}</p>
            <p className="flex items-center gap-2 border-l border-white/[0.07] bg-[#0A7CFF]/[0.07] px-5 py-4 text-white sm:px-7">
              <span className="hm-grad-bg h-2 w-2 rounded-full" /> Aialap
            </p>
          </div>
          {ROWS.map(([bad, good]) => (
            <div
              key={good}
              className="grid grid-cols-2 border-b border-white/[0.05] last:border-b-0"
            >
              <p className="flex gap-2.5 px-5 py-4 text-[13.5px] text-slate-500 sm:px-7">
                <X className="mt-0.5 h-4 w-4 shrink-0 text-rose-400/70" /> {bad}
              </p>
              <p className="flex gap-2.5 border-l border-white/[0.07] bg-[#0A7CFF]/[0.04] px-5 py-4 text-[13.5px] text-slate-100 sm:px-7">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />{" "}
                {good}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Pricing                                                             */
/* ------------------------------------------------------------------ */

export interface LandingCreditPackage {
  id: string;
  name: string;
  amountBdt: number;
  credits: number;
}

export function Pricing({
  freeCredits,
  packages,
  home,
  lang,
}: {
  freeCredits: number;
  packages: LandingCreditPackage[];
  home: string | null;
  lang: Lang;
}) {
  const t = (en: string, bn: string) => tr(lang, en, bn);
  const credits = (n: number) => `${num(lang, n)} ${t("credits", "ক্রেডিট")}`;
  const ledger = [
    {
      icon: <MessageSquareText className="h-4 w-4 text-[#0A7CFF]" />,
      label: t("Text and comment replies", "টেক্সট ও কমেন্ট রিপ্লাই"),
      amount: `−${credits(CREDIT_COSTS.TEXT)}`,
    },
    {
      icon: <ImageIcon className="h-4 w-4 text-[#9b1cff]" />,
      label: t("Finding products from a photo and replying", "ছবি দেখে প্রোডাক্ট খোঁজা ও উত্তর"),
      amount: `−${credits(CREDIT_COSTS.IMAGE)}`,
    },
    {
      icon: <Mic className="h-4 w-4 text-[#FF4F8B]" />,
      label: t("Listening to voice messages and replying", "ভয়েস মেসেজ শুনে উত্তর"),
      amount: `−${credits(CREDIT_COSTS.VOICE)}`,
    },
    {
      icon: <UserRound className="h-4 w-4 text-emerald-300" />,
      label: t("Manual replies", "ম্যানুয়াল উত্তর"),
      amount: t("Free", "ফ্রি"),
      free: true,
    },
  ];
  const facts = [
    {
      icon: Gift,
      title: t(`Start with ${num(lang, freeCredits)} free credits`, `${num(lang, freeCredits)} ফ্রি ক্রেডিট দিয়ে শুরু`),
      body: t("Yours as soon as you sign up, no card needed. Try it on your own page.", "অ্যাকাউন্ট খুললেই পাবেন, কোনো কার্ড লাগে না। নিজের পেজে চালিয়ে দেখুন।"),
    },
    {
      icon: RotateCcw,
      title: t("No reply delivered, no charge", "উত্তর না গেলে খরচ নেই"),
      body: t("If a reply fails to reach the customer for any reason, the credits come back automatically.", "কোনো কারণে উত্তর গ্রাহকের কাছে না পৌঁছালে ক্রেডিট নিজে থেকেই ফেরত আসে।"),
    },
    {
      icon: UserRound,
      title: t("Replying yourself is free", "নিজের হাতে উত্তর একদম ফ্রি"),
      body: t("Take over a chat and send as many replies as you like (text, photos or emoji). No credits are taken.", "চ্যাট নিজের হাতে নিয়ে যত খুশি উত্তর দিন (টেক্সট, ছবি বা ইমোজি), কোনো ক্রেডিট কাটে না।"),
    },
    {
      icon: BellRing,
      title: t("Top up with bKash, Nagad or Rocket", "বিকাশ, নগদ ও রকেটে টপ-আপ"),
      body: t("Pick a package and pay. Paid credits are added automatically once the payment is confirmed.", "প্যাকেজ বেছে পেমেন্ট করুন, কনফার্ম হলেই পেইড ক্রেডিট নিজে থেকে যোগ হয়ে যায়।"),
    },
  ];
  return (
    <section id="pricing" className="relative scroll-mt-28 py-16 sm:py-20">
      <Glow className="left-0 top-1/4 h-[500px] w-[500px] bg-[#7B3CFF]/15" />
      <div className="container relative">
        <SectionHead
          kicker={t("Pricing and packages", "খরচ ও প্যাকেজ")}
          title={t("No monthly subscription,", "মাসিক সাবস্ক্রিপশন নেই,")}
          accent={t("you pay only for AI replies", "খরচ শুধু AI উত্তরে")}
          description={t(
            `${credits(CREDIT_COSTS.TEXT)} for text, ${credits(CREDIT_COSTS.IMAGE)} for a photo and ${credits(CREDIT_COSTS.VOICE)} for a voice message. Every manual reply from your team is completely free.`,
            `টেক্সটে ${credits(CREDIT_COSTS.TEXT)}, ছবিতে ${credits(CREDIT_COSTS.IMAGE)}, আর ভয়েস মেসেজে ${credits(CREDIT_COSTS.VOICE)}। আপনার টিমের সব ম্যানুয়াল উত্তর সম্পূর্ণ ফ্রি।`,
          )}
        />
        <div className="mt-14 grid gap-5 lg:grid-cols-[1fr_1.15fr]">
          <div
            data-reveal
            className="hm-card hm-ring relative overflow-hidden rounded-3xl p-7 sm:p-8"
          >
            <div
              aria-hidden
              className="absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#0A7CFF]/25 blur-3xl"
            />
            <p className="relative text-sm font-medium text-slate-400">
              {t("Starting at just", "শুরু মাত্র")}
            </p>
            <p className="relative mt-2 font-bn-num text-5xl font-bold leading-none text-white sm:text-6xl">
              {`৳${num(lang, packages.length > 0 ? Math.min(...packages.map((p) => p.amountBdt)) : 39)}`}
              {lang === "bn" ? (
                <>
                  {" "}
                  <span className="hm-grad text-3xl sm:text-4xl">থেকে</span>
                </>
              ) : null}
            </p>
            <p className="relative mt-3 text-[15px] text-slate-400">
              {t("৳0 monthly fee · no contract · top up any time", "মাসিক ফি ৳০ · চুক্তি নেই · যখন খুশি রিচার্জ")}
            </p>
            <ul className="relative mt-7 space-y-2">
              {ledger.map((r) => (
                <li
                  key={r.label}
                  className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-4 py-3 text-sm"
                >
                  {r.icon}
                  <span className="flex-1 text-slate-200">{r.label}</span>
                  <span
                    className={cn(
                      "font-bn-num font-semibold",
                      "free" in r
                        ? "text-emerald-300"
                        : "text-rose-300",
                    )}
                  >
                    {r.amount}
                  </span>
                </li>
              ))}
            </ul>
            <PrimaryCta
              href={home ?? "/register"}
              className="relative mt-8 w-full"
            >
              {home
                ? t("Open dashboard", "ড্যাশবোর্ড খুলুন")
                : t(`Get ${num(lang, freeCredits)} free credits`, `${num(lang, freeCredits)} ফ্রি ক্রেডিট নিন`)}
            </PrimaryCta>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {facts.map((f) => (
              <div
                key={f.title}
                data-reveal
                className="hm-card rounded-3xl p-6"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-white">
                  <f.icon className="h-5 w-5" />
                </span>
                <p className="mt-4 font-display text-lg font-bold text-white">
                  {f.title}
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                  {f.body}
                </p>
              </div>
            ))}
          </div>
        </div>

        {packages.length > 0 && (
          <div
            data-reveal
            className="mt-8 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5"
          >
            {packages.map((pkg, idx) => {
              const popular = pkg.name.includes("জনপ্রিয়") || idx === 2;
              return (
                <div
                  key={pkg.id}
                  className={cn(
                    "hm-card relative flex flex-col justify-between rounded-2xl p-5 transition-colors",
                    popular
                      ? "border-[#0A7CFF]/50 bg-[#0A7CFF]/[0.07]"
                      : "hover:border-white/15",
                  )}
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-300">
                      {pkg.name}
                    </p>
                    <p className="mt-2 font-bn-num text-3xl font-bold text-white">
                      ৳{num(lang, pkg.amountBdt)}
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1.5 font-bn-num text-sm font-semibold text-emerald-300">
                      <Coins className="h-3.5 w-3.5" /> {credits(pkg.credits)}
                    </p>
                  </div>
                  <Link
                    href={home ? "/dashboard/credits" : "/register"}
                    className={cn(
                      "mt-5 inline-flex h-9 items-center justify-center rounded-xl text-xs font-semibold transition-colors",
                      popular
                        ? "bg-gradient-to-r from-[#0a7cff] to-[#0b35c8] text-white"
                        : "border border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/[0.08]",
                    )}
                  >
                    {home ? t("Buy package", "প্যাকেজ কিনুন") : t("Get started", "শুরু করুন")}
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Setup                                                               */
/* ------------------------------------------------------------------ */

const setupSteps = (lang: Lang) =>
  lang === "en"
    ? [
        { title: "Create an account", body: "One click with Google, or with email and password. Your shop is set up for you." },
        { title: "Add products", body: "One at a time, or hundreds at once by uploading an Excel/CSV file." },
        { title: "Write your rules", body: "Delivery charges, payment and return policy, reply language and special instructions." },
        { title: "Connect your page", body: "Connect your Facebook page and Instagram, then turn on comment replies in settings." },
        { title: "Test, then go live", body: "Comment on a post or message the page from another account, then relax." },
      ]
    : [
        { title: "অ্যাকাউন্ট খুলুন", body: "Google দিয়ে এক ক্লিকে, অথবা ইমেইল-পাসওয়ার্ডে। দোকান নিজে থেকেই তৈরি হয়ে যায়।" },
        { title: "প্রোডাক্ট তুলুন", body: "একটা একটা করে অথবা Excel/CSV ফাইল আপলোড করে শত শত প্রোডাক্ট একসাথে তুলুন।" },
        { title: "নিয়ম লিখে দিন", body: "ডেলিভারি চার্জ, পেমেন্ট আর রিটার্ন পলিসি, উত্তরের ভাষা আর বিশেষ নির্দেশনা।" },
        { title: "পেজ জুড়ুন", body: "Facebook পেজ আর Instagram কানেক্ট করুন, সেটিংসে কমেন্ট রিপ্লাই চালু করুন।" },
        { title: "টেস্ট করে লাইভ", body: "আরেকটা অ্যাকাউন্ট থেকে পোস্টে কমেন্ট বা পেজে মেসেজ করে দেখুন, তারপর নিশ্চিন্ত।" },
      ];

export function Setup({ lang }: { lang: Lang }) {
  const SETUP = setupSteps(lang);
  return (
    <section className="relative py-16 sm:py-20">
      <div className="container">
        <SectionHead
          kicker={tr(lang, "Setup", "সেটআপ")}
          title={tr(lang, "From sign-up to first order,", "সাইন আপ থেকে প্রথম অর্ডার,")}
          accent={tr(lang, "in one sitting", "এক বসাতেই")}
          description={tr(
            lang,
            "No developer needed. Every step is as easy as filling in a form on the dashboard.",
            "কোনো ডেভেলপার লাগবে না। প্রতিটা ধাপ ড্যাশবোর্ডে একটা ফর্ম পূরণের মতোই সহজ।",
          )}
        />
        <div className="relative mt-14">
          <div
            aria-hidden
            className="absolute left-0 right-0 top-6 hidden h-px bg-white/[0.08] lg:block"
          >
            <div
              data-line
              className="h-full origin-left bg-gradient-to-r from-[#0A7CFF] via-[#9b1cff] to-[#FF4F8B]"
            />
          </div>
          <ol className="grid gap-8 sm:grid-cols-2 lg:grid-cols-5 lg:gap-6">
            {SETUP.map((s, i) => (
              <li key={s.title} data-reveal className="relative">
                <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-[#0b0c10] font-bn-num text-lg font-bold text-white shadow-[0_0_0_6px_#050608]">
                  {num(lang, i + 1)}
                </span>
                <p className="mt-5 font-display text-lg font-bold text-white">
                  {s.title}
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                  {s.body}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Security                                                            */
/* ------------------------------------------------------------------ */

const trust = (lang: Lang) =>
  lang === "en"
    ? [
        { icon: ShieldCheck, title: "Every shop is separate", body: "Each business’s products, chats and orders live in their own workspace. No other shop can ever see them." },
        { icon: FileCheck2, title: "Verified messages", body: "Every message and comment from Meta is accepted only after its signature checks out." },
        { icon: KeyRound, title: "We never ask for passwords", body: "No Facebook or Instagram password needed. Only a page connection token, which you can revoke any time." },
        { icon: LockKeyhole, title: "Secure sign-in", body: "Google sign-in or hashed passwords, with signed sessions." },
        { icon: ReceiptText, title: "Transparent accounts", body: "Where every credit went and when it was added: the full ledger, right in front of you." },
      ]
    : [
        { icon: ShieldCheck, title: "প্রতিটা দোকান আলাদা", body: "প্রতিটা ব্যবসার প্রোডাক্ট, চ্যাট আর অর্ডার আলাদা ওয়ার্কস্পেসে। অন্য কোনো দোকান কখনো দেখতে পায় না।" },
        { icon: FileCheck2, title: "যাচাই করা মেসেজ", body: "Meta থেকে আসা প্রতিটা মেসেজ আর কমেন্টের সিগনেচার মিলিয়ে তবেই নেওয়া হয়।" },
        { icon: KeyRound, title: "পাসওয়ার্ড কখনো চাই না", body: "Facebook বা Instagram-এর পাসওয়ার্ড লাগে না। শুধু পেজ কানেক্ট করার টোকেন, যা যেকোনো সময় বাতিল করা যায়।" },
        { icon: LockKeyhole, title: "নিরাপদ লগইন", body: "Google সাইন-ইন, অথবা হ্যাশ করে রাখা পাসওয়ার্ড, সাথে সাইন করা সেশন।" },
        { icon: ReceiptText, title: "স্বচ্ছ হিসাব", body: "প্রতিটা ক্রেডিট কোথায় খরচ হলো, কবে যোগ হলো, পুরো লেজার আপনার চোখের সামনে।" },
      ];

export function Security({ lang }: { lang: Lang }) {
  const TRUST = trust(lang);
  return (
    <section className="relative py-16 sm:py-20">
      <div className="container">
        <SectionHead
          kicker={tr(lang, "Security", "নিরাপত্তা")}
          title={tr(lang, "Your shop’s data", "আপনার দোকানের তথ্য")}
          accent={tr(lang, "stays locked", "থাকে তালাবদ্ধ")}
          description={tr(lang, "What is stored where, and who can see it, with nothing hidden.", "কোথায় কী থাকে, কে দেখতে পায়: কোনো লুকোছাপা ছাড়া।")}
        />
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {TRUST.map((t) => (
            <div
              key={t.title}
              data-reveal
              className="hm-card group rounded-3xl p-5 transition-colors hover:border-white/15"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300">
                <t.icon className="h-5 w-5" />
              </span>
              <p className="mt-5 font-display text-[17px] font-bold text-white">
                {t.title}
              </p>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-400">
                {t.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* FAQ                                                                 */
/* ------------------------------------------------------------------ */

/** Landing FAQ; also feeds the FAQPage JSON-LD on the landing page. */
export function faqItems(freeCredits: number, lang: Lang = "bn"): { q: string; a: string }[] {
  if (lang === "en") return faqItemsEn(freeCredits);
  return [
    {
      q: "কমেন্টের উত্তর কীভাবে দেয়?",
      a: "Facebook পেজ বা Instagram পোস্টে কেউ কমেন্ট করলে AI কমেন্টের নিচে তার নাম ধরে ছোট্ট একটা উত্তর দেয়, আর তার Messenger বা Instagram ইনবক্সে দাম, স্টক আর ডেলিভারির পুরো তথ্য পাঠায়। গ্রাহক ইনবক্সে উত্তর দিলে চ্যাট চলতে থাকে আপনার Inbox-এ।",
    },
    {
      q: "কমেন্টের উত্তর নিজের মতো লিখে রাখা যায়?",
      a: "যায়। সেটিংসে একটা ফিক্সড পাবলিক রিপ্লাই লিখে রাখুন, যেমন “{name}, ইনবক্স চেক করুন ✅”। {name}-এর জায়গায় গ্রাহকের নাম বসে যাবে। খালি রাখলে AI প্রতিটা কমেন্ট পড়ে আলাদা উত্তর লেখে। পাবলিক রিপ্লাই আর ইনবক্স মেসেজ আলাদা করে বন্ধও করা যায়।",
    },
    {
      q: "সব কমেন্টেই কি উত্তর দেবে?",
      a: "না। স্প্যাম, গালাগালি, অন্য বিক্রেতার লিংক আর শুধু বন্ধুকে ট্যাগ করা কমেন্ট AI এড়িয়ে যায়, এগুলোতে ক্রেডিটও কাটে না। আপনার পেজের নিজের কমেন্টেও উত্তর দেয় না।",
    },
    {
      q: "AI ভুল কিছু বলে ফেললে?",
      a: "AI উত্তর দেয় শুধু আপনার ক্যাটালগ আর সেটিংস থেকে, দাম বা স্টক নিজে বানায় না। যা জানে না, সেখানে টিমকে ডাকে। আর ইনবক্স থেকে যেকোনো চ্যাট এক ক্লিকে নিজের হাতে নিতে পারেন।",
    },
    {
      q: "কোন কোন ভাষায় উত্তর দেয়?",
      a: "বাংলা, Banglish আর English। সেটিংসে ‘অটো’ রাখলে গ্রাহক যে ভাষায় লেখেন সেই ভাষায় উত্তর যায়; চাইলে নির্দিষ্ট একটা ভাষাও বেছে দিতে পারেন।",
    },
    {
      q: "Facebook-এর পাসওয়ার্ড দিতে হবে?",
      a: "কখনোই না। Messenger আর Instagram কানেক্ট হয় পেজের অ্যাক্সেস টোকেন দিয়ে। কানেকশন বাদ দিতে চাইলে ড্যাশবোর্ড থেকেই চ্যানেলটা মুছে দিন।",
    },
    {
      q: "গ্রাহক ভয়েস মেসেজ বা ছবি পাঠালে কি AI বুঝতে পারে?",
      a: "হ্যাঁ! গ্রাহক বাংলা বা Banglish-এ ভয়েস মেসেজ পাঠালে AI তা শুনে বুঝে উত্তর দেয়, আর প্রোডাক্টের ছবি পাঠালে ক্যাটালগ থেকে মিলিয়ে দাম ও স্টক জানিয়ে দেয়।",
    },
    {
      q: "খরচের হিসাবটা কীভাবে হয়?",
      a: `টেক্সট ও কমেন্ট রিপ্লাইয়ে ${num("bn", CREDIT_COSTS.TEXT)} ক্রেডিট, ছবি প্রসেসিংসহ রিপ্লাইয়ে ${num("bn", CREDIT_COSTS.IMAGE)} ক্রেডিট এবং ভয়েস মেসেজে ${num("bn", CREDIT_COSTS.VOICE)} ক্রেডিট কাটে। শুরুতে ${num("bn", freeCredits)} ক্রেডিট ফ্রি। উত্তর না পৌঁছালে ক্রেডিট ফেরত আসে, টিমের ম্যানুয়াল উত্তরে কোনো খরচ নেই।`,
    },
    {
      q: "ক্রেডিট শেষ হয়ে গেলে কী হয়?",
      a: "ক্রেডিট কমে এলে ড্যাশবোর্ডে সতর্কবার্তা দেখায়। পুরো শেষ হলে AI উত্তর দেওয়া থামায়, কিন্তু গ্রাহকের মেসেজ ইনবক্সে আসতেই থাকে, আপনি নিজে উত্তর দিতে পারবেন। রিচার্জ করলেই AI আবার চালু।",
    },
    {
      q: "অর্ডারগুলো কোথায় পাবো?",
      a: "ড্যাশবোর্ডের Orders পেজে: গ্রাহকের নাম, ফোন, ঠিকানা, প্রোডাক্ট, ডেলিভারি চার্জ আর মোট টাকাসহ। সেখান থেকেই কনফার্ম বা বাতিল করুন; বাতিল করলে স্টক নিজে থেকে ফেরত যায়।",
    },
    {
      q: "মাঝে মাঝে নিজে উত্তর দিতে চাই, সম্ভব?",
      a: "অবশ্যই। যেকোনো চ্যাটে ‘Human takeover’ চালু করলে সেই চ্যাটে AI থেমে যায়, আপনি ইনবক্স থেকে উত্তর দেন। কাজ শেষে বন্ধ করলেই AI আবার দায়িত্ব নেয়।",
    },
  ];
}

function faqItemsEn(freeCredits: number): { q: string; a: string }[] {
  return [
    {
      q: "How does it reply to comments?",
      a: "When someone comments on your Facebook page or Instagram post, the AI posts a short reply under it using their name, and sends the full price, stock and delivery details to their Messenger or Instagram inbox. If the customer replies there, the chat continues in your Inbox.",
    },
    {
      q: "Can I write my own comment reply?",
      a: "Yes. Save a fixed public reply in settings, such as “{name}, check your inbox ✅”. The customer’s name replaces {name}. Leave it empty and the AI writes a fresh reply for each comment. Public replies and inbox messages can each be turned off.",
    },
    {
      q: "Will it reply to every comment?",
      a: "No. The AI skips spam, abuse, other sellers’ links and comments that only tag a friend, and no credits are taken for them. It doesn’t reply to your page’s own comments either.",
    },
    {
      q: "What if the AI says something wrong?",
      a: "The AI answers only from your catalog and settings and never makes up prices or stock. When it doesn’t know, it calls your team. You can also take over any chat from the inbox in one click.",
    },
    {
      q: "Which languages does it reply in?",
      a: "Bangla, Banglish and English. With ‘Auto’ in settings it replies in whatever language the customer writes; you can also pick one fixed language.",
    },
    {
      q: "Do I have to give my Facebook password?",
      a: "Never. Messenger and Instagram connect with the page’s access token. To remove the connection, delete the channel from the dashboard.",
    },
    {
      q: "Can the AI understand voice messages and photos?",
      a: "Yes! When a customer sends a voice message in Bangla or Banglish, the AI listens and replies. When they send a product photo, it matches it to your catalog and tells them the price and stock.",
    },
    {
      q: "How is the cost calculated?",
      a: `Text and comment replies take ${CREDIT_COSTS.TEXT} credits, replies that process a photo take ${CREDIT_COSTS.IMAGE} credits and voice messages take ${CREDIT_COSTS.VOICE} credits. You start with ${freeCredits} free credits. Credits come back if a reply isn’t delivered, and your team’s manual replies cost nothing.`,
    },
    {
      q: "What happens when credits run out?",
      a: "The dashboard warns you when credits run low. When they run out, the AI stops replying, but customer messages keep arriving in the inbox and you can answer them yourself. Top up and the AI is back on.",
    },
    {
      q: "Where do I find the orders?",
      a: "On the dashboard’s Orders page, with the customer’s name, phone, address, products, delivery charge and total. Confirm or cancel from there; cancelling returns the stock automatically.",
    },
    {
      q: "Can I reply myself sometimes?",
      a: "Of course. Turn on ‘Human takeover’ in any chat and the AI pauses there while you reply from the inbox. Turn it off when you are done and the AI takes over again.",
    },
  ];
}

export function Faq({ freeCredits, lang }: { freeCredits: number; lang: Lang }) {
  const items = faqItems(freeCredits, lang);
  return (
    <section id="faq" className="relative scroll-mt-28 py-16 sm:py-20">
      <div className="container grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHead
            kicker={tr(lang, "FAQ", "প্রশ্ন-উত্তর")}
            title={tr(lang, "Got", "প্রশ্ন")}
            accent={tr(lang, "questions?", "আছে?")}
            description={tr(
              lang,
              "Not answered here? Create an account and look around the dashboard. Every feature can be tried with the free credits.",
              "এখানে না পেলে অ্যাকাউন্ট খুলে ড্যাশবোর্ড ঘুরে দেখুন। ফ্রি ক্রেডিটেই সব ফিচার চালিয়ে দেখা যায়।",
            )}
          />
        </div>
        <FaqList items={items} />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Final CTA + footer                                                  */
/* ------------------------------------------------------------------ */

export function FinalCta({
  freeCredits,
  home,
  lang,
}: {
  freeCredits: number;
  home: string | null;
  lang: Lang;
}) {
  return (
    <section className="px-3 py-12 sm:px-5 sm:py-16">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2.25rem] border border-white/10 px-6 py-16 text-center sm:px-12 sm:py-24">
        <div
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(ellipse_80%_70%_at_50%_0%,rgb(10_124_255/0.45),transparent_70%)]"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_85%_100%,rgb(255_79_139/0.25),transparent_70%)]"
        />
        <div
          aria-hidden
          className="hm-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,#000_20%,transparent_75%)]"
        />
        <div
          aria-hidden
          data-drift="-90"
          className="absolute -left-16 top-10 h-40 w-40 rounded-full border border-white/10"
        />
        <div
          aria-hidden
          data-drift="120"
          className="absolute -right-10 bottom-0 h-64 w-64 rounded-full border border-dashed border-white/10"
        />
        <div className="relative">
          <h2
            data-words
            className="mx-auto max-w-3xl font-display text-4xl font-extrabold leading-[1.15] tracking-tight text-white sm:text-6xl"
          >
            <Words text={tr(lang, "Let AI handle the inbox and comments,", "ইনবক্স আর কমেন্ট সামলাক AI,")} />{" "}
            <Words text={tr(lang, "you run the business.", "আপনি সামলান ব্যবসা।")} className="hm-grad" />
          </h2>
          <p
            data-reveal
            className="mx-auto mt-6 max-w-xl text-base text-slate-300 sm:text-lg"
          >
            {tr(
              lang,
              `Try it on your own page today with ${num(lang, freeCredits)} free credits. Your first order might come in tonight.`,
              `${num(lang, freeCredits)} ফ্রি ক্রেডিটে আজই নিজের পেজে চালিয়ে দেখুন। প্রথম অর্ডারটা হয়তো আজ রাতেই আসবে।`,
            )}
          </p>
          <div
            data-reveal
            className="mt-10 flex flex-wrap items-center justify-center gap-3"
          >
            <PrimaryCta href={home ?? "/register"}>
              {home ? tr(lang, "Open dashboard", "ড্যাশবোর্ড খুলুন") : tr(lang, "Create a free account", "ফ্রি অ্যাকাউন্ট খুলুন")}
            </PrimaryCta>
            {!home ? (
              <Link
                href="/login"
                className="inline-flex h-12 items-center rounded-full border border-white/15 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-white/10"
              >
                {tr(lang, "I already have an account", "আগে থেকেই অ্যাকাউন্ট আছে")}
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

type FooterCol = {
  title: string;
  links: { label: string; href: string; page?: boolean }[];
};

const footerCols = (lang: Lang, viewer: HomeViewer | null): FooterCol[] => [
  {
    title: tr(lang, "Product", "প্রোডাক্ট"),
    links: [
      { label: tr(lang, "How it works", "কীভাবে কাজ করে"), href: "#how" },
      { label: tr(lang, "Features", "ফিচার"), href: "#features" },
      { label: tr(lang, "Pricing", "খরচ"), href: "#pricing" },
    ],
  },
  // Logged-in visitors get their dashboard/account instead of sign-up/login links.
  viewer
    ? {
        title: tr(lang, "Your account", "আপনার অ্যাকাউন্ট"),
        links: [
          { label: tr(lang, "Dashboard", "ড্যাশবোর্ড"), href: viewer.dashboardHref, page: true },
          ...(viewer.accountHref ? [{ label: tr(lang, "Account", "অ্যাকাউন্ট"), href: viewer.accountHref, page: true }] : []),
          { label: tr(lang, "FAQ", "প্রশ্ন-উত্তর"), href: "#faq" },
        ],
      }
    : {
        title: tr(lang, "Get started", "শুরু করুন"),
        links: [
          { label: tr(lang, "Create a free account", "ফ্রি অ্যাকাউন্ট খুলুন"), href: "/register", page: true },
          { label: tr(lang, "Log in", "লগইন"), href: "/login", page: true },
          { label: tr(lang, "FAQ", "প্রশ্ন-উত্তর"), href: "#faq" },
        ],
      },
  {
    title: tr(lang, "Policies", "নীতিমালা"),
    links: [
      { label: tr(lang, "Privacy policy", "প্রাইভেসি পলিসি"), href: `/privacy${lang === "bn" ? "?lang=bn" : ""}`, page: true },
      { label: tr(lang, "Terms", "শর্তাবলি"), href: `/terms${lang === "bn" ? "?lang=bn" : ""}`, page: true },
    ],
  },
];

export type FooterContact = {
  supportPhone: string | null;
  whatsappNumber: string | null;
  telegramHandle: string | null;
  supportEmail: string | null;
  facebookUrl: string | null;
  youtubeUrl: string | null;
} | null;

/** wa.me wants digits only, with the country code (01XXXXXXXXX → 8801XXXXXXXXX). */

export function HomeFooter({
  viewer,
  contact,
  lang,
}: {
  viewer: HomeViewer | null;
  contact: FooterContact;
  lang: Lang;
}) {
  // Support channels + socials, shown together as one row of round brand-coloured icon buttons.
  const tg = contact?.telegramHandle?.replace(/^@/, "");
  const channels = [
    contact?.supportPhone && {
      icon: <Phone className="h-4 w-4" />,
      label: `${tr(lang, "Phone", "ফোন")}: ${contact.supportPhone}`,
      href: `tel:${contact.supportPhone}`,
      tone: "text-sky-300 hover:bg-sky-500 hover:text-white",
    },
    contact?.whatsappNumber && {
      icon: <WhatsappIcon className="h-4 w-4" />,
      label: `WhatsApp: ${contact.whatsappNumber}`,
      href: waLink(contact.whatsappNumber),
      external: true,
      tone: "text-emerald-300 hover:bg-[#25D366] hover:text-white",
    },
    tg && {
      icon: <Send className="h-4 w-4" />,
      label: `Telegram: @${tg}`,
      href: `https://t.me/${tg}`,
      external: true,
      tone: "text-sky-300 hover:bg-[#229ED9] hover:text-white",
    },
    contact?.supportEmail && {
      icon: <Mail className="h-4 w-4" />,
      label: `${tr(lang, "Email", "ইমেইল")}: ${contact.supportEmail}`,
      href: `mailto:${contact.supportEmail}`,
      tone: "text-violet-300 hover:bg-violet-500 hover:text-white",
    },
    contact?.facebookUrl && {
      icon: <FacebookIcon className="h-4 w-4" />,
      label: "Facebook",
      href: contact.facebookUrl,
      external: true,
      tone: "text-slate-200 hover:bg-[#1877F2] hover:text-white",
    },
    contact?.youtubeUrl && {
      icon: <YoutubeIcon className="h-4 w-4" />,
      label: "YouTube",
      href: contact.youtubeUrl,
      external: true,
      tone: "text-slate-200 hover:bg-[#FF0000] hover:text-white",
    },
  ].filter(Boolean) as {
    icon: ReactNode;
    label: string;
    href: string;
    external?: boolean;
    tone: string;
  }[];

  const legalPhone = contact?.supportPhone?.trim() || contact?.whatsappNumber?.trim() || null;
  const legalEmail = contact?.supportEmail?.trim() || "support@aialap.com";
  const legalRows: { icon: ReactNode; text: string; href?: string; strong?: boolean }[] = [
    { icon: <UserRound className="h-4 w-4" />, text: `${tr(lang, "Operated by", "পরিচালনায়:")} ${LEGAL_OPERATOR.name}`, strong: true },
    { icon: <MapPin className="h-4 w-4" />, text: LEGAL_OPERATOR.address },
    ...(legalPhone
      ? [{ icon: <Phone className="h-4 w-4" />, text: legalPhone, href: `tel:${legalPhone.replace(/[^\d+]/g, "")}` }]
      : []),
    { icon: <Mail className="h-4 w-4" />, text: legalEmail, href: `mailto:${legalEmail}` },
  ];

  const cols = footerCols(lang, viewer);
  return (
    <footer className="relative overflow-hidden border-t border-white/[0.06]">
      {/* Brand-gradient hairline + soft glow */}
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#1f5bff]/60 to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-72 w-[700px] -translate-x-1/2 rounded-full bg-[#1f5bff]/10 blur-[120px]"
      />

      <div className="container relative grid gap-12 py-14 lg:grid-cols-[1.3fr_2fr]">
        <div className="max-w-sm">
          <HomeLogo lang={lang} />
          <p className="mt-5 text-sm leading-relaxed text-slate-400">
            {tr(
              lang,
              "Replies on Messenger, Instagram and post comments, and takes orders. The AI sales agent built for online businesses in Bangladesh.",
              "Messenger, Instagram আর পোস্টের কমেন্টে উত্তর দেয়, অর্ডার নেয়। বাংলাদেশের অনলাইন ব্যবসার জন্য তৈরি AI সেলস এজেন্ট।",
            )}
          </p>
          {/* Who runs Aialap, in plain text: Meta Business Verification checks the site for this. */}
          <div className="mt-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-white">
              {tr(lang, "Business information", "ব্যবসার তথ্য")}
            </p>
            <ul lang="en" className="mt-3.5 space-y-2 text-sm leading-6 text-slate-400">
              {legalRows.map((r) => (
                <li key={r.text} className="flex items-start gap-2.5">
                  {/* h-6 = one line of text, so the icon centres on the first line even when the address wraps. */}
                  <span className="flex h-6 w-4 shrink-0 items-center justify-center text-slate-500">
                    {r.icon}
                  </span>
                  {r.href ? (
                    <a href={r.href} className="transition-colors hover:text-white">
                      {r.text}
                    </a>
                  ) : (
                    <span className={r.strong ? "text-slate-200" : undefined}>{r.text}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
          {cols.map((col) => (
            <div key={col.title}>
              <p className="text-xs font-semibold uppercase tracking-wider text-white">
                {col.title}
              </p>
              <ul className="mt-4 space-y-3 text-sm">
                {col.links.map((l) => (
                  <li key={l.href}>
                    {l.page ? (
                      <Link
                        href={l.href}
                        className="text-slate-400 transition-colors hover:text-white"
                      >
                        {l.label}
                      </Link>
                    ) : (
                      <a
                        href={l.href}
                        className="text-slate-400 transition-colors hover:text-white"
                      >
                        {l.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="container relative flex flex-col gap-3 border-t border-white/[0.06] pb-24 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:py-6">
        <p>© {num(lang, new Date().getFullYear())} Aialap · {tr(lang, "All rights reserved", "সর্বস্বত্ব সংরক্ষিত")}</p>
        {channels.length > 0 ? (
          <ul aria-label={tr(lang, "Contact", "যোগাযোগ")} className="flex flex-wrap items-center gap-2">
            {channels.map((c) => (
              <li key={c.href}>
                <a
                  href={c.href}
                  {...(c.external
                    ? { target: "_blank", rel: "noopener noreferrer" }
                    : {})}
                  aria-label={c.label}
                  title={c.label}
                  className={`flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] transition-all duration-200 hover:-translate-y-0.5 hover:border-transparent hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${c.tone}`}
                >
                  {c.icon}
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </footer>
  );
}
