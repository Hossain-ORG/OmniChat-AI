"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, Brain, Coins, Hand, Inbox, Languages, MessageSquareText, Package, PenLine, Power, ReceiptText, Truck, UserRound } from "lucide-react";
import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { cn } from "@/lib/utils";
import { gsap, MOTION_OK, ScrollTrigger, useGSAP } from "./gsap";
import { Glow, In, Out, PhoneShell, SectionHead, toBn } from "./ui";

/* ------------------------------------------------------------------ */
/* Stats                                                               */
/* ------------------------------------------------------------------ */

export function Stats({ freeCredits }: { freeCredits: number }) {
  const items: { node: ReactNode; label: string }[] = [
    { node: "২৪/৭", label: "আপনি ঘুমালেও ইনবক্স আর কমেন্টের উত্তর যায়" },
    {
      node: (
        <span className="flex items-baseline gap-2">
          <span data-count="3">৩</span>
          <span className="hm-grad text-xl font-bold sm:text-3xl">চ্যানেল</span>
        </span>
      ),
      label: "Messenger, Instagram আর পোস্টের কমেন্ট, সব এক জায়গায়",
    },
    { node: <span data-count="0" data-prefix="৳">৳০</span>, label: "মাসিক সাবস্ক্রিপশন সম্পূর্ণ ফ্রি, খরচ শুধু পাঠানো উত্তরে" },
    { node: <span data-count={freeCredits}>{toBn(freeCredits)}</span>, label: "ফ্রি ক্রেডিট দিয়ে এখনই শুরু করুন, কোনো পেমেন্ট সেটআপের ঝামেলা নেই" },
  ];
  return (
    <section className="container relative">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-white/[0.07] bg-white/[0.07] lg:grid-cols-4">
        {items.map((s) => (
          <div key={s.label} data-reveal className="bg-[#08090c] p-6 sm:p-8">
            <p className="font-bn-num text-3xl font-bold tracking-tight text-white sm:text-5xl">{s.node}</p>
            <p className="mt-2 text-sm text-slate-400">{s.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Chat → order, scroll-driven                                         */
/* ------------------------------------------------------------------ */

const STEPS = [
  { icon: BookOpen, title: "দাম, স্টক, সাইজ সব ক্যাটালগ থেকে", body: "AI শুধু আপনার প্রোডাক্ট লিস্ট থেকে উত্তর দেয়, দাম কখনো নিজে বানায় না। কোনটা স্টকে আছে, কোন সাইজ-রং পাওয়া যায়, ঠিকঠাক বলে।", chip: "ক্যাটালগ → সঠিক দাম আর স্টক" },
  { icon: Languages, title: "গ্রাহক যেভাবে লেখে, সেভাবেই বোঝে", body: "Banglish, বাংলা বা English, বানান এলোমেলো হলেও বোঝে। উত্তর দেয় আপনার বেছে নেওয়া ভাষায়, অথবা অটো মোডে গ্রাহকের ভাষায়।", chip: "অটো · বাংলা · Banglish · English" },
  { icon: Truck, title: "ডেলিভারি চার্জ নিজেই হিসাব করে", body: "ঠিকানা ঢাকার ভিতরে না বাইরে দেখে আপনার সেট করা চার্জ যোগ করে। পেমেন্ট আর রিটার্ন পলিসিও বলে আপনার কথামতো।", chip: "ঢাকার ভিতরে ৳৬০ · বাইরে ৳১২০" },
  { icon: UserRound, title: "নাম, ফোন, ঠিকানা গুছিয়ে নেয়", body: "অর্ডারের আগে দরকারি সব তথ্য এক মেসেজে চেয়ে নেয়, কিছু বাদ পড়লে আবার জিজ্ঞেস করে। কিছুই আন্দাজে বসায় না।", chip: "নাম → ১১ ডিজিটের ফোন → পুরো ঠিকানা" },
  { icon: ReceiptText, title: "অর্ডার কনফার্ম, সাথে সাথে ড্যাশবোর্ডে", body: "গ্রাহক পায় অর্ডার নম্বর আর পুরো হিসাব। Orders পেজে নতুন অর্ডার চলে আসে, স্টক নিজে থেকেই কমে যায়।", chip: "অর্ডার #১০৫৭ → ড্যাশবোর্ড · স্টক আপডেট" },
];

const IG = "NB";
const MESSAGES: { step: number; node: ReactNode }[] = [
  {
    step: 0,
    node: (
      // Customer sends a photo of the kurti first, like they do from a post or screenshot.
      <div className="flex justify-end">
        <div className="relative h-[190px] w-[136px] overflow-hidden rounded-[18px] border border-black/[0.06]">
          <Image src="/home/kurti.jpg" alt="গ্রাহকের পাঠানো কুর্তির ছবি" fill sizes="136px" className="object-cover object-[center_15%]" />
        </div>
      </div>
    ),
  },
  { step: 0, node: <Out ig>apu ei kurti ta koto? L size ase?</Out> },
  { step: 0, node: <In ig initials={IG}>{"Embroidered Cotton Kurti ৳১,৪৫০ 🌸\nM, L আর XL সাইজ স্টকে আছে।"}</In> },
  { step: 1, node: <Out ig>L ta nibo. color ki ki ase?</Out> },
  { step: 1, node: <In ig initials={IG}>L সাইজে মেরুন আর অফ-হোয়াইট আছে আপু। কোনটা রাখবো?</In> },
  { step: 2, node: <Out ig>maroon. Chattogram e delivery charge koto?</Out> },
  { step: 2, node: <In ig initials={IG}>ঢাকার বাইরে ডেলিভারি ৳১২০, ক্যাশ অন ডেলিভারি ✅</In> },
  { step: 3, node: <In ig initials={IG}>অর্ডার কনফার্ম করতে নাম, ফোন নম্বর আর পুরো ঠিকানা দিন।</In> },
  { step: 3, node: <Out ig>Sadia Islam, 01712998877, House 12, Agrabad, Chattogram</Out> },
  { step: 4, node: <In ig initials={IG}>{"✅ অর্ডার #১০৫৭ কনফার্ম!\nCotton Kurti (L, মেরুন) × ১ · ৳১,৪৫০\nডেলিভারি · ৳১২০\nমোট ৳১,৫৭০ · ক্যাশ অন ডেলিভারি"}</In> },
];

export function ChatToOrder() {
  const root = useRef<HTMLElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<number | null>(null); // null → static: show everything
  const active = step ?? STEPS.length - 1;

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(`${MOTION_OK} and (min-width: 1024px)`, () => {
        setStep(0);
        gsap.utils.toArray<HTMLElement>("[data-o-step]", root.current).forEach((el, i) => {
          ScrollTrigger.create({ trigger: el, start: "top 55%", end: "bottom 55%", onToggle: (s) => s.isActive && setStep(i) });
        });
        gsap.fromTo("[data-o-rail]", { scaleY: 0 }, { scaleY: 1, ease: "none", scrollTrigger: { trigger: "[data-o-steps]", start: "top 55%", end: "bottom 55%", scrub: true } });
        return () => setStep(null);
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  useLayoutEffect(() => {
    const vp = viewport.current;
    const tr = track.current;
    if (!vp || !tr) return;
    let last: HTMLElement | null = null;
    tr.querySelectorAll<HTMLElement>("[data-m-step]").forEach((el) => {
      if (Number(el.dataset.mStep) <= active) last = el;
    });
    const el = last as HTMLElement | null;
    tr.style.transform = `translateY(${el ? Math.min(0, vp.clientHeight - (el.offsetTop + el.offsetHeight) - 16) : 0}px)`;
  }, [active]);

  return (
    <section id="how" ref={root} className="relative scroll-mt-28 py-16 sm:py-20">
      <div className="container">
        <SectionHead
          kicker="ইনবক্স থেকে অর্ডার"
          title="স্ক্রল করুন, দেখুন কীভাবে"
          accent="একটা চ্যাট অর্ডার হয়ে যায়"
          description="পাশের ফোনে Nadia’s Boutique-এর একটা Instagram চ্যাট। প্রতিটা ধাপে AI কী করছে, বাঁ দিকে লেখা আছে।"
        />
        <div className="mt-14 grid gap-12 lg:mt-4 lg:grid-cols-[1fr_380px] lg:gap-16">
          <div data-o-steps className="relative lg:pb-[10vh] lg:pt-[8vh]">
            <div aria-hidden className="absolute bottom-[10vh] left-[19px] top-[8vh] hidden w-px bg-white/[0.08] lg:block">
              <div data-o-rail className="h-full w-full origin-top bg-gradient-to-b from-[#0A7CFF] via-[#9b1cff] to-[#FF4F8B]" />
            </div>
            <ol className="space-y-10 lg:space-y-0">
              {STEPS.map((s, i) => (
                <li
                  key={s.title}
                  data-o-step
                  className={cn("relative transition-opacity duration-500 lg:flex lg:min-h-[40vh] lg:items-center lg:pl-16", step !== null && i !== step && "lg:opacity-30")}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "absolute left-0 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border transition-all duration-500 lg:flex",
                      i <= active ? "hm-grad-bg border-transparent text-white shadow-[0_0_24px_rgb(123_60_255/0.7)]" : "border-white/10 bg-[#0a0b0f] text-slate-500",
                    )}
                  >
                    <s.icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-mono text-xs text-slate-500">
                      <span className="hm-grad font-semibold">{toBn(String(i + 1).padStart(2, "0"))}</span> / {toBn("05")}
                    </p>
                    <h3 className="mt-3 font-display text-2xl font-bold text-white sm:text-3xl">{s.title}</h3>
                    <p className="mt-3 max-w-lg text-base leading-relaxed text-slate-400">{s.body}</p>
                    <span className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-[13px] text-slate-200">
                      <span className="hm-grad-bg h-1.5 w-1.5 rounded-full" />
                      {s.chip}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="relative">
            <div className="lg:sticky lg:top-[calc(50vh-330px)]">
              <div className="relative mx-auto w-fit">
                <div aria-hidden className="absolute -inset-10 rounded-full bg-[#FF4F8B]/15 blur-3xl" />
                <PhoneShell name="Nadia's Boutique" initials={IG} app="instagram">
                  <div ref={viewport} className="absolute inset-0 overflow-hidden px-3">
                    <div ref={track} className="space-y-2 pt-3 transition-transform duration-700 ease-out">
                      <p className="pb-1 text-center text-[11px] font-medium text-black/40">আজ 2:14 PM</p>
                      {MESSAGES.map((m, i) => (
                        <div
                          key={i}
                          data-m-step={m.step}
                          className={cn("transition-all duration-500 ease-out", m.step <= active ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0")}
                        >
                          {m.node}
                        </div>
                      ))}
                    </div>
                  </div>
                </PhoneShell>
                <div
                  className={cn(
                    "hm-card absolute -left-4 bottom-40 w-60 rounded-2xl p-4 backdrop-blur-xl transition-all duration-700 ease-out sm:-left-52",
                    active === STEPS.length - 1 ? "translate-y-0 scale-100 opacity-100" : "pointer-events-none translate-y-6 scale-95 opacity-0",
                  )}
                >
                  <p className="flex items-center gap-2 text-[11px] text-slate-400">
                    <Package className="h-3.5 w-3.5 text-[#9b1cff]" /> ড্যাশবোর্ড · Orders
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-white">নতুন অর্ডার #১০৫৭</p>
                  <div className="mt-1 flex items-center justify-between text-xs">
                    <span className="text-slate-400">Sadia Islam · Instagram</span>
                    <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-medium text-amber-300">Pending</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Dashboard features bento                                            */
/* ------------------------------------------------------------------ */

function Tile({ icon: Icon, title, body, className, children }: { icon: typeof Inbox; title: string; body: string; className?: string; children?: ReactNode }) {
  return (
    <div
      data-reveal
      className={cn(
        "hm-card group relative overflow-hidden rounded-3xl p-6 transition-colors duration-500 hover:border-white/15",
        className,
      )}
    >
      <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 h-48 w-48 rounded-full bg-[#7B3CFF]/0 blur-3xl transition-colors duration-700 group-hover:bg-[#7B3CFF]/25" />
      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-white">
        <Icon className="h-5 w-5" />
      </span>
      <h3 className="mt-4 font-display text-lg font-bold text-white">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{body}</p>
      {children}
    </div>
  );
}

export function Features() {
  return (
    <section id="features" className="relative scroll-mt-28 py-16 sm:py-20">
      <Glow className="right-0 top-1/3 h-[500px] w-[500px] bg-[#0A7CFF]/15" />
      <div className="container relative">
        <SectionHead
          kicker="ড্যাশবোর্ড"
          title="ইনবক্স থেকে হিসাব,"
          accent="সব এক জায়গায়"
          description="ইনবক্স, কমেন্ট, অর্ডার, প্রোডাক্ট, চ্যানেল আর ক্রেডিট। ফোন থেকেও চলে, ল্যাপটপ থেকেও।"
        />
        <div className="mt-14 grid gap-4 md:grid-cols-6">
          <Tile
            icon={Inbox}
            title="এক ইনবক্সে সব চ্যাট"
            body="Messenger আর Instagram-এর সব কথোপকথন এক জায়গায়। কোনটা AI চালাচ্ছে, কোনটায় মানুষ দরকার, এক নজরে। অপঠিত মেসেজ আলাদা করে গোনা থাকে।"
            className="md:col-span-4"
          >
            <ul className="mt-5 space-y-2">
              {[
                { n: "Tanvir Ahmed", m: "অর্ডার #১০৪২ কনফার্ম ✅", icon: <FacebookIcon className="h-3.5 w-3.5 text-[#0A7CFF]" />, tag: "AI", tone: "bg-[#0A7CFF]/15 text-[#8cc4ff]" },
                { n: "Sadia Islam", m: "maroon L ta nibo", icon: <InstagramIcon className="h-3.5 w-3.5 text-[#FF4F8B]" />, tag: "AI", tone: "bg-[#0A7CFF]/15 text-[#8cc4ff]" },
                { n: "Mehedi Hasan", m: "product ekhono pai nai…", icon: <FacebookIcon className="h-3.5 w-3.5 text-[#0A7CFF]" />, tag: "মানুষ দরকার", tone: "bg-amber-400/15 text-amber-300" },
              ].map((r) => (
                <li key={r.n} className="flex items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.03] px-3.5 py-2.5">
                  {r.icon}
                  <span className="w-28 shrink-0 truncate text-[13px] font-medium text-white">{r.n}</span>
                  <span className="min-w-0 flex-1 truncate text-[13px] text-slate-400">{r.m}</span>
                  <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-medium", r.tone)}>{r.tag}</span>
                </li>
              ))}
            </ul>
          </Tile>
          <Tile icon={ReceiptText} title="AI ও ম্যানুয়াল অর্ডার" body="AI নিজেই অর্ডার নেয়, আবার চাইলে আপনিও ম্যানুয়ালি অর্ডার এন্ট্রি করতে পারবেন। এক ক্লিকে কনফার্ম বা বাতিল।" className="md:col-span-2">
            <div className="mt-5 grid grid-cols-3 gap-2 text-center">
              {[
                { l: "Pending", n: "৭", c: "text-amber-300" },
                { l: "Confirmed", n: "১৬", c: "text-emerald-300" },
                { l: "Cancelled", n: "২", c: "text-rose-300" },
              ].map((s) => (
                <div key={s.l} className="rounded-xl border border-white/[0.05] bg-white/[0.03] py-2.5">
                  <p className={cn("font-bn-num text-xl font-bold", s.c)}>{s.n}</p>
                  <p className="text-[10px] text-slate-500">{s.l}</p>
                </div>
              ))}
            </div>
          </Tile>
          <Tile icon={MessageSquareText} title="কমেন্টের পুরো হিসাব" body="কোন কমেন্টে কী উত্তর গেল, কোনটা এড়ানো হলো আর কেন, সব Comments পেজে।" className="md:col-span-2" />
          <Tile icon={Package} title="Excel/CSV ক্যাটালগ" body="দাম, স্টক, সাইজ-রং, ছবি ও ক্যাটাগরিসহ প্রোডাক্ট দিন বা Excel/CSV থেকে এক ক্লিকে ইমপোর্ট করুন।" className="md:col-span-2" />
          <Tile icon={Truck} title="আপনার নিয়ম, AI-এর মুখে" body="ঢাকার ভিতরে-বাইরের ডেলিভারি চার্জ, পেমেন্ট আর রিটার্ন পলিসি একবার লিখে দিন।" className="md:col-span-2" />
          <Tile icon={Brain} title="আগের কথা আর অর্ডার মনে রাখে" body="একই গ্রাহক আবার লিখলে আগের চ্যাট আর অর্ডার দেখে উত্তর দেয়। “আমার অর্ডার কোথায়?” জিজ্ঞেস করলে বলতে পারে।" className="md:col-span-3" />
          <Tile icon={Languages} title="ভয়েস, ছবি ও ৩ ভাষা" body="বাংলা/Banglish/English টেক্সট ছাড়াও গ্রাহকের পাঠানো ভয়েস মেসেজ শুনে ও ছবি দেখে AI নির্ভুল উত্তর দেয়।" className="md:col-span-3" />
          <Tile icon={Coins} title="প্রতিটা ক্রেডিটের হিসাব" body="কোন উত্তরে কত গেল, কবে রিচার্জ হলো, পুরো লেজার আপনার চোখের সামনে।" className="md:col-span-3" />
          <Tile icon={Power} title="নিয়ন্ত্রণ আপনার হাতে" body="এক সুইচে পুরো দোকানের AI বন্ধ বা চালু। চাইলে শুধু নির্দিষ্ট একটা চ্যাট নিজের হাতে নিন।" className="md:col-span-3" />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Human takeover + teach the AI                                       */
/* ------------------------------------------------------------------ */

function DarkBubble({ from, children }: { from: "me" | "ai" | "team"; children: ReactNode }) {
  return (
    <div className={cn("flex", from === "me" ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3.5 py-2 text-[13.5px] leading-relaxed",
          from === "me" && "rounded-br-md bg-[#0A7CFF] text-white",
          from === "ai" && "rounded-bl-md border border-white/[0.07] bg-white/[0.07] text-slate-100",
          from === "team" && "rounded-bl-md border border-amber-400/25 bg-amber-400/10 text-amber-50",
        )}
      >
        {from !== "me" ? (
          <span className={cn("mb-0.5 block text-[10px] font-semibold uppercase tracking-wider", from === "ai" ? "text-[#8cc4ff]" : "text-amber-300")}>
            {from === "ai" ? "✦ Aialap" : "নুসরাত · টিম"}
          </span>
        ) : null}
        {children}
      </div>
    </div>
  );
}

export function HandoffAndTeach() {
  return (
    <section className="relative py-16 sm:py-20">
      <div className="container">
        <SectionHead
          kicker="মানুষ আর AI, একসাথে"
          title="দরকার হলে AI থামে,"
          accent="আপনি ধরেন"
          description="AI যেখানে পারে না, সেখানে জোর করে উত্তর দেয় না। আর কীভাবে কথা বলবে, সেটা নতুন সেলসম্যানকে শেখানোর মতো করে লিখে দেন।"
        />
        <div className="mt-14 grid gap-5 lg:grid-cols-2">
          <div data-reveal className="hm-card rounded-3xl p-6 sm:p-7">
            <p className="flex items-center gap-2 text-sm font-semibold text-white">
              <Hand className="h-5 w-5 text-amber-300" /> হিউম্যান টেকওভার
            </p>
            <div className="mt-5 space-y-2.5 rounded-2xl border border-white/[0.05] bg-black/30 p-4">
              <DarkBubble from="me">vai 3 din hoye gelo product pai nai 😡</DarkBubble>
              <p className="py-1 text-center text-[11px] font-medium text-amber-300/90">⚑ AI টিমকে ডেকেছে · কারণ: ডেলিভারি নিয়ে অভিযোগ · AI থেমে আছে</p>
              <DarkBubble from="team">দুঃখিত ভাইয়া! কুরিয়ারে খোঁজ নিয়েছি, আজ বিকেলেই পৌঁছে যাবে।</DarkBubble>
            </div>
            <ul className="mt-6 space-y-3 text-sm leading-relaxed text-slate-300">
              {[
                "গ্রাহক অভিযোগ করলে, রেগে গেলে বা মানুষ চাইলে AI নিজেই টিমকে ডাকে, কারণসহ",
                "ডাক পড়লে সেই চ্যাটে AI সাথে সাথে থেমে যায়, গ্রাহককে জানিয়ে দেয় টিম আসছে",
                "এক ক্লিকে যেকোনো চ্যাট নিজের হাতে নিন, উত্তর যায় সরাসরি Messenger বা Instagram-এ",
                "কাজ শেষে এক টগলে চ্যাট আবার AI-এর হাতে, আপনার উত্তরগুলোও সে মনে রাখে",
              ].map((t) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300" />
                  {t}
                </li>
              ))}
            </ul>
          </div>

          <div data-reveal className="hm-card rounded-3xl p-6 sm:p-7">
            <p className="flex items-center gap-2 text-sm font-semibold text-white">
              <PenLine className="h-5 w-5 text-[#9b1cff]" /> AI-কে শেখান
            </p>
            <div className="mt-5 rounded-2xl border border-dashed border-white/15 bg-black/30 p-4">
              <p className="text-[11px] font-medium text-slate-500">AI-এর জন্য বিশেষ নির্দেশনা</p>
              <p className="mt-2 text-[14px] leading-relaxed text-slate-200">
                গ্রাহককে ‘ভাইয়া/আপু’ বলে সম্বোধন করবে। ঈদ উপলক্ষে সব নেকব্যান্ডে ১০% ছাড়ের কথা জানাবে। অর্ডারের পর ধন্যবাদ দেবে।
                <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 animate-blink bg-[#9b1cff]" />
              </p>
            </div>
            <div className="mt-3 space-y-2.5">
              <DarkBubble from="me">neckband er offer ase?</DarkBubble>
              <DarkBubble from="ai">জি ভাইয়া! ঈদ উপলক্ষে সব নেকব্যান্ডে ১০% ছাড় চলছে 🎉</DarkBubble>
            </div>
            <ul className="mt-6 space-y-3 text-sm leading-relaxed text-slate-300">
              {["নিজের ভাষায় লিখুন, কোনো কোড বা ফরম্যাট লাগে না", "ব্যবসার বর্ণনা, অফার, কথার ধরন: যা লিখবেন, AI সেটাই মানবে", "সেভ করলেই পরের মেসেজ থেকে নতুন নিয়ম চালু"].map((t) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#9b1cff]" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
