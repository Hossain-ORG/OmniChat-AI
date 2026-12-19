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
import { Glow, HomeLogo, PrimaryCta, SectionHead, toBn, Words } from "./ui";
import type { HomeViewer } from "./user-menu";

/* ------------------------------------------------------------------ */
/* Compare                                                             */
/* ------------------------------------------------------------------ */

const ROWS = [
  [
    "কমেন্টে কেউ উত্তর না দিলে গ্রাহক চলে যায়",
    "প্রতিটা কমেন্টে নাম ধরে উত্তর, সাথে ইনবক্সে পুরো তথ্য",
  ],
  [
    "নির্দিষ্ট বাটনে চাপ না দিলে কিছুই বোঝে না",
    "সাধারণ কথাবার্তার মতো প্রশ্ন বোঝে, বানান ভুল হলেও",
  ],
  [
    "Banglish দেখলে বোঝে না",
    "বাংলা, Banglish, English: তিনটাই বোঝে, তিনটাতেই উত্তর দেয়",
  ],
  [
    "দাম জিজ্ঞেস করলে শুধু “ইনবক্স চেক করুন”",
    "ক্যাটালগ থেকে আসল দাম, স্টক আর সাইজ বলে",
  ],
  [
    "অর্ডারের জন্য গ্রাহককে ফর্মে পাঠায়",
    "চ্যাটেই নাম-ফোন-ঠিকানা নিয়ে ডেলিভারি চার্জসহ অর্ডার কনফার্ম করে",
  ],
  [
    "প্রতিবার নতুন করে শুরু, আগের কিছু জানে না",
    "আগের কথোপকথন আর অর্ডার দেখে উত্তর দেয়",
  ],
  [
    "অভিযোগ এলেও একই রেডিমেড উত্তর",
    "টিমকে ডাকে, কারণ লিখে রাখে, নিজে থেমে যায়",
  ],
  [
    "ব্যবহার না করলেও মাসে মাসে সাবস্ক্রিপশন",
    "সাবস্ক্রিপশন নেই, খরচ শুধু পাঠানো উত্তরে",
  ],
];

export function Compare() {
  return (
    <section className="relative py-16 sm:py-20">
      <div className="container">
        <SectionHead
          kicker="পার্থক্যটা কোথায়"
          title="সাধারণ বট আটকে যায়,"
          accent="Aialap অর্ডার শেষ করে"
          align="center"
        />
        <div
          data-reveal
          className="hm-card mx-auto mt-14 max-w-5xl overflow-hidden rounded-3xl"
        >
          <div className="grid grid-cols-2 border-b border-white/[0.07] text-sm font-semibold">
            <p className="px-5 py-4 text-slate-500 sm:px-7">সাধারণ বট</p>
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
}: {
  freeCredits: number;
  packages: LandingCreditPackage[];
  home: string | null;
}) {
  const ledger = [
    {
      icon: <MessageSquareText className="h-4 w-4 text-[#0A7CFF]" />,
      label: "টেক্সট ও কমেন্ট রিপ্লাই",
      amount: `−${toBn(CREDIT_COSTS.TEXT)} ক্রেডিট`,
    },
    {
      icon: <ImageIcon className="h-4 w-4 text-[#9b1cff]" />,
      label: "ছবি দেখে প্রোডাক্ট খোঁজা ও উত্তর",
      amount: `−${toBn(CREDIT_COSTS.IMAGE)} ক্রেডিট`,
    },
    {
      icon: <Mic className="h-4 w-4 text-[#FF4F8B]" />,
      label: "ভয়েস মেসেজ শুনে উত্তর",
      amount: `−${toBn(CREDIT_COSTS.VOICE)} ক্রেডিট`,
    },
    {
      icon: <UserRound className="h-4 w-4 text-emerald-300" />,
      label: "ম্যানুয়াল উত্তর",
      amount: "ফ্রি",
    },
  ];
  const facts = [
    {
      icon: Gift,
      title: `${toBn(freeCredits)} ফ্রি ক্রেডিট দিয়ে শুরু`,
      body: "অ্যাকাউন্ট খুললেই পাবেন, কোনো কার্ড লাগে না। নিজের পেজে চালিয়ে দেখুন।",
    },
    {
      icon: RotateCcw,
      title: "উত্তর না গেলে খরচ নেই",
      body: "কোনো কারণে উত্তর গ্রাহকের কাছে না পৌঁছালে ক্রেডিট নিজে থেকেই ফেরত আসে।",
    },
    {
      icon: UserRound,
      title: "নিজের হাতে উত্তর একদম ফ্রি",
      body: "চ্যাট নিজের হাতে নিয়ে যত খুশি উত্তর দিন (টেক্সট, ছবি বা ইমোজি)—কোনো ক্রেডিট কাটে না।",
    },
    {
      icon: BellRing,
      title: "বিকাশ, নগদ ও রকেটে টপ-আপ",
      body: "প্যাকেজ বেছে পেমেন্ট করুন, কনফার্ম হলেই পেইড ক্রেডিট নিজে থেকে যোগ হয়ে যায়।",
    },
  ];
  return (
    <section id="pricing" className="relative scroll-mt-28 py-16 sm:py-20">
      <Glow className="left-0 top-1/4 h-[500px] w-[500px] bg-[#7B3CFF]/15" />
      <div className="container relative">
        <SectionHead
          kicker="খরচ ও প্যাকেজ"
          title="মাসিক সাবস্ক্রিপশন নেই,"
          accent="খরচ শুধু AI উত্তরে"
          description={`টেক্সটে ${toBn(CREDIT_COSTS.TEXT)} ক্রেডিট, ছবিতে ${toBn(CREDIT_COSTS.IMAGE)} ক্রেডিট, আর ভয়েস মেসেজে ${toBn(CREDIT_COSTS.VOICE)} ক্রেডিট। আপনার টিমের সব ম্যানুয়াল উত্তর সম্পূর্ণ ফ্রি।`}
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
              শুরু মাত্র
            </p>
            <p className="relative mt-2 font-bn-num text-5xl font-bold leading-none text-white sm:text-6xl">
              {packages.length > 0 ? `৳${toBn(Math.min(...packages.map((p) => p.amountBdt)))}` : "৳৩৯"}{" "}
              <span className="hm-grad text-3xl sm:text-4xl">থেকে</span>
            </p>
            <p className="relative mt-3 text-[15px] text-slate-400">
              মাসিক ফি ৳০ · চুক্তি নেই · যখন খুশি রিচার্জ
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
                      r.amount === "ফ্রি"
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
                ? "ড্যাশবোর্ড খুলুন"
                : `${toBn(freeCredits)} ফ্রি ক্রেডিট নিন`}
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
              const popular = pkg.name.includes("জনপ্রিয়") || idx === 2;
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
                      ৳{toBn(pkg.amountBdt)}
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1.5 font-bn-num text-sm font-semibold text-emerald-300">
                      <Coins className="h-3.5 w-3.5" /> {toBn(pkg.credits)}{" "}
                      ক্রেডিট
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
                    {home ? "প্যাকেজ কিনুন" : "শুরু করুন"}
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

const SETUP = [
  {
    title: "অ্যাকাউন্ট খুলুন",
    body: "Google দিয়ে এক ক্লিকে, অথবা ইমেইল-পাসওয়ার্ডে। দোকান নিজে থেকেই তৈরি হয়ে যায়।",
  },
  {
    title: "প্রোডাক্ট তুলুন",
    body: "একটা একটা করে অথবা Excel/CSV ফাইল আপলোড করে শত শত প্রোডাক্ট একসাথে তুলুন।",
  },
  {
    title: "নিয়ম লিখে দিন",
    body: "ডেলিভারি চার্জ, পেমেন্ট আর রিটার্ন পলিসি, উত্তরের ভাষা আর বিশেষ নির্দেশনা।",
  },
  {
    title: "পেজ জুড়ুন",
    body: "Facebook পেজ আর Instagram কানেক্ট করুন, সেটিংসে কমেন্ট রিপ্লাই চালু করুন।",
  },
  {
    title: "টেস্ট করে লাইভ",
    body: "আরেকটা অ্যাকাউন্ট থেকে পোস্টে কমেন্ট বা পেজে মেসেজ করে দেখুন, তারপর নিশ্চিন্ত।",
  },
];

export function Setup() {
  return (
    <section className="relative py-16 sm:py-20">
      <div className="container">
        <SectionHead
          kicker="সেটআপ"
          title="সাইন আপ থেকে প্রথম অর্ডার,"
          accent="এক বসাতেই"
          description="কোনো ডেভেলপার লাগবে না। প্রতিটা ধাপ ড্যাশবোর্ডে একটা ফর্ম পূরণের মতোই সহজ।"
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
                  {toBn(i + 1)}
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

const TRUST = [
  {
    icon: ShieldCheck,
    title: "প্রতিটা দোকান আলাদা",
    body: "প্রতিটা ব্যবসার প্রোডাক্ট, চ্যাট আর অর্ডার আলাদা ওয়ার্কস্পেসে। অন্য কোনো দোকান কখনো দেখতে পায় না।",
  },
  {
    icon: FileCheck2,
    title: "যাচাই করা মেসেজ",
    body: "Meta থেকে আসা প্রতিটা মেসেজ আর কমেন্টের সিগনেচার মিলিয়ে তবেই নেওয়া হয়।",
  },
  {
    icon: KeyRound,
    title: "পাসওয়ার্ড কখনো চাই না",
    body: "Facebook বা Instagram-এর পাসওয়ার্ড লাগে না। শুধু পেজ কানেক্ট করার টোকেন, যা যেকোনো সময় বাতিল করা যায়।",
  },
  {
    icon: LockKeyhole,
    title: "নিরাপদ লগইন",
    body: "Google সাইন-ইন, অথবা হ্যাশ করে রাখা পাসওয়ার্ড, সাথে সাইন করা সেশন।",
  },
  {
    icon: ReceiptText,
    title: "স্বচ্ছ হিসাব",
    body: "প্রতিটা ক্রেডিট কোথায় খরচ হলো, কবে যোগ হলো, পুরো লেজার আপনার চোখের সামনে।",
  },
];

export function Security() {
  return (
    <section className="relative py-16 sm:py-20">
      <div className="container">
        <SectionHead
          kicker="নিরাপত্তা"
          title="আপনার দোকানের তথ্য"
          accent="থাকে তালাবদ্ধ"
          description="কোথায় কী থাকে, কে দেখতে পায়: কোনো লুকোছাপা ছাড়া।"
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
export function faqItems(freeCredits: number): { q: string; a: string }[] {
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
      q: "গ্রাহক ভয়েস মেসেজ বা ছবি পাঠালে কি AI বুঝতে পারে?",
      a: "হ্যাঁ! গ্রাহক বাংলা বা Banglish-এ ভয়েস মেসেজ পাঠালে AI তা শুনে বুঝে উত্তর দেয়, আর প্রোডাক্টের ছবি পাঠালে ক্যাটালগ থেকে মিলিয়ে দাম ও স্টক জানিয়ে দেয়।",
    },
    {
      q: "খরচের হিসাবটা কীভাবে হয়?",
      a: `টেক্সট ও কমেন্ট রিপ্লাইয়ে ${toBn(CREDIT_COSTS.TEXT)} ক্রেডিট, ছবি প্রসেসিংসহ রিপ্লাইয়ে ${toBn(CREDIT_COSTS.IMAGE)} ক্রেডিট এবং ভয়েস মেসেজে ${toBn(CREDIT_COSTS.VOICE)} ক্রেডিট কাটে। শুরুতে ${toBn(freeCredits)} ক্রেডিট ফ্রি। উত্তর না পৌঁছালে ক্রেডিট ফেরত আসে, টিমের ম্যানুয়াল উত্তরে কোনো খরচ নেই।`,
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

export function Faq({ freeCredits }: { freeCredits: number }) {
  const items = faqItems(freeCredits);
  return (
    <section id="faq" className="relative scroll-mt-28 py-16 sm:py-20">
      <div className="container grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHead
            kicker="প্রশ্ন-উত্তর"
            title="প্রশ্ন"
            accent="আছে?"
            description="এখানে না পেলে অ্যাকাউন্ট খুলে ড্যাশবোর্ড ঘুরে দেখুন। ফ্রি ক্রেডিটেই সব ফিচার চালিয়ে দেখা যায়।"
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
}: {
  freeCredits: number;
  home: string | null;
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
            <Words text="ইনবক্স আর কমেন্ট সামলাক AI," />{" "}
            <Words text="আপনি সামলান ব্যবসা।" className="hm-grad" />
          </h2>
          <p
            data-reveal
            className="mx-auto mt-6 max-w-xl text-base text-slate-300 sm:text-lg"
          >
            {toBn(freeCredits)} ফ্রি ক্রেডিটে আজই নিজের পেজে চালিয়ে দেখুন।
            প্রথম অর্ডারটা হয়তো আজ রাতেই আসবে।
          </p>
          <div
            data-reveal
            className="mt-10 flex flex-wrap items-center justify-center gap-3"
          >
            <PrimaryCta href={home ?? "/register"}>
              {home ? "ড্যাশবোর্ড খুলুন" : "ফ্রি অ্যাকাউন্ট খুলুন"}
            </PrimaryCta>
            {!home ? (
              <Link
                href="/login"
                className="inline-flex h-12 items-center rounded-full border border-white/15 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-white/10"
              >
                আগে থেকেই অ্যাকাউন্ট আছে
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

const FOOTER_COLS: FooterCol[] = [
  {
    title: "প্রোডাক্ট",
    links: [
      { label: "কীভাবে কাজ করে", href: "#how" },
      { label: "ফিচার", href: "#features" },
      { label: "খরচ", href: "#pricing" },
    ],
  },
  {
    title: "শুরু করুন",
    links: [
      { label: "ফ্রি অ্যাকাউন্ট খুলুন", href: "/register", page: true },
      { label: "লগইন", href: "/login", page: true },
      { label: "প্রশ্ন-উত্তর", href: "#faq" },
    ],
  },
  {
    title: "নীতিমালা",
    links: [
      { label: "প্রাইভেসি পলিসি", href: "/privacy", page: true },
      { label: "শর্তাবলি", href: "/terms", page: true },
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
}: {
  viewer: HomeViewer | null;
  contact: FooterContact;
}) {
  // Support channels + socials, shown together as one row of round brand-coloured icon buttons.
  const tg = contact?.telegramHandle?.replace(/^@/, "");
  const channels = [
    contact?.supportPhone && {
      icon: <Phone className="h-4 w-4" />,
      label: `ফোন: ${contact.supportPhone}`,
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
      label: `ইমেইল: ${contact.supportEmail}`,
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
    { icon: <UserRound className="h-4 w-4" />, text: `Operated by ${LEGAL_OPERATOR.name}`, strong: true },
    { icon: <MapPin className="h-4 w-4" />, text: LEGAL_OPERATOR.address },
    ...(legalPhone
      ? [{ icon: <Phone className="h-4 w-4" />, text: legalPhone, href: `tel:${legalPhone.replace(/[^\d+]/g, "")}` }]
      : []),
    { icon: <Mail className="h-4 w-4" />, text: legalEmail, href: `mailto:${legalEmail}` },
  ];

  // Logged-in visitors get their dashboard/account instead of sign-up/login links.
  const cols = FOOTER_COLS.map((col) =>
    col.title === "শুরু করুন" && viewer
      ? {
          title: "আপনার অ্যাকাউন্ট",
          links: [
            { label: "ড্যাশবোর্ড", href: viewer.dashboardHref, page: true },
            ...(viewer.accountHref
              ? [{ label: "অ্যাকাউন্ট", href: viewer.accountHref, page: true }]
              : []),
            { label: "প্রশ্ন-উত্তর", href: "#faq" },
          ],
        }
      : col,
  );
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
          <HomeLogo />
          <p className="mt-5 text-sm leading-relaxed text-slate-400">
            Messenger, Instagram আর পোস্টের কমেন্টে উত্তর দেয়, অর্ডার নেয়।
            বাংলাদেশের অনলাইন ব্যবসার জন্য তৈরি AI সেলস এজেন্ট।
          </p>
          {/* Who runs Aialap, in plain text: Meta Business Verification checks the site for this. */}
          <div className="mt-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-white">
              ব্যবসার তথ্য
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
        <p>© {toBn(new Date().getFullYear())} Aialap · সর্বস্বত্ব সংরক্ষিত</p>
        {channels.length > 0 ? (
          <ul aria-label="যোগাযোগ" className="flex flex-wrap items-center gap-2">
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
