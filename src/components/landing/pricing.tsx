"use client";

import Link from "next/link";
import { useRef } from "react";
import { ArrowRight, BellRing, Gift, Globe, RotateCcw, UserRound } from "lucide-react";
import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { Button } from "@/components/ui/button";
import { gsap, MOTION_OK, useGSAP } from "./gsap";
import { SectionHeading, toBn } from "./primitives";

const LEDGER = [
  { icon: <FacebookIcon className="h-3.5 w-3.5 text-[#1877F2]" />, label: "AI উত্তর · Messenger", amount: "−১", tone: "text-rose-300" },
  { icon: <InstagramIcon className="h-3.5 w-3.5 text-pink-400" />, label: "AI উত্তর · Instagram", amount: "−১", tone: "text-rose-300" },
  { icon: <UserRound className="h-3.5 w-3.5 text-amber-300" />, label: "টিমের উত্তর · Messenger", amount: "৳০ — ফ্রি", tone: "text-slate-400" },
  { icon: <Globe className="h-3.5 w-3.5 text-brand-300" />, label: "AI উত্তর · ওয়েবসাইট", amount: "−১", tone: "text-rose-300" },
];

export function Pricing({ freeCredits, home }: { freeCredits: number; home: string | null }) {
  const root = useRef<HTMLElement>(null);
  const start = Math.max(freeCredits, 3);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const counter = root.current?.querySelector<HTMLElement>("[data-balance]");
        const bar = root.current?.querySelector<HTMLElement>("[data-balance-bar]");
        if (!counter || !bar) return;
        const rows = gsap.utils.toArray<HTMLElement>("[data-ledger]", root.current);
        const state = { v: start };
        const render = () => {
          counter.textContent = toBn(Math.round(state.v));
          bar.style.transform = `scaleX(${state.v / start})`;
        };
        gsap.set(rows, { autoAlpha: 0, y: -10 });
        render();
        const tl = gsap.timeline({ repeat: -1, repeatDelay: 1.2, paused: true });
        let spent = 0;
        LEDGER.forEach((row, i) => {
          const isAi = row.amount.startsWith("−");
          if (isAi) spent += 1;
          const target = start - spent;
          tl.to(rows[i], { autoAlpha: 1, y: 0, duration: 0.45, ease: "power3.out" }, `+=${i === 0 ? 0.6 : 1.1}`);
          if (isAi) tl.to(state, { v: target, duration: 0.5, ease: "power2.out", onUpdate: render }, "<");
        });
        tl.to(rows, { autoAlpha: 0, duration: 0.4 }, "+=1.8").to(state, { v: start, duration: 0.6, onUpdate: render }, "<");
        gsap.timeline({
          scrollTrigger: { trigger: "[data-meter]", start: "top 80%", end: "bottom 10%", onToggle: (self) => (self.isActive ? tl.play() : tl.pause()) },
        });
      });
      return () => mm.revert();
    },
    { scope: root, dependencies: [start] },
  );

  return (
    <section id="pricing" ref={root} className="relative scroll-mt-20 py-24 sm:py-32">
      <div className="container">
        <SectionHeading
          eyebrow="Credit-based pricing"
          title="খরচ হয় শুধু"
          accent="পাঠানো উত্তরে"
          description="সাবস্ক্রিপশন বা প্যাকেজের ঝামেলা নেই। AI-এর যে উত্তর গ্রাহকের কাছে পৌঁছায়, শুধু তার জন্য এক ক্রেডিট — আপনার টিমের উত্তর একদম ফ্রি।"
        />

        <div className="mt-14 grid gap-4 lg:grid-cols-[1.15fr_1fr]">
          {/* Live meter */}
          <div data-meter data-reveal className="ring-gradient glass relative overflow-hidden rounded-3xl p-6 sm:p-8">
            <div aria-hidden className="absolute -right-24 -top-24 h-64 w-64 rounded-full bg-fuchsia-500/20 blur-3xl" />
            <div className="relative flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="text-sm font-medium text-slate-400">১ উত্তর = ১ ক্রেডিট</p>
                <p className="mt-3 flex items-baseline gap-3">
                  <span data-balance className="font-bn-num text-6xl font-bold tracking-tight text-white sm:text-7xl">
                    {toBn(start)}
                  </span>
                  <span className="text-lg text-slate-400">ক্রেডিট বাকি</span>
                </p>
              </div>
              <span className="flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-3 py-1.5 text-xs text-emerald-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> AI চালু · সব চ্যানেলে
              </span>
            </div>
            <div className="relative mt-6 h-3 overflow-hidden rounded-full bg-white/[0.06]">
              <div data-balance-bar className="h-full w-full origin-left rounded-full bg-gradient-to-r from-brand-400 via-violet-400 to-fuchsia-400 transition-none" />
            </div>
            <div className="relative mt-6 space-y-2">
              {LEDGER.map((r) => (
                <div key={r.label} data-ledger className="flex items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.03] px-3.5 py-2.5 text-[13px]">
                  {r.icon}
                  <span className="flex-1 text-slate-300">{r.label}</span>
                  <span className={`font-bn-num font-semibold ${r.tone}`}>{r.amount}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Facts */}
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { icon: <Gift className="h-4 w-4" />, title: `${toBn(freeCredits)} ফ্রি ক্রেডিট দিয়ে শুরু`, body: "অ্যাকাউন্ট খুললেই পাবেন — কোনো কার্ড লাগে না। নিজের পেজে চালিয়ে দেখুন।" },
              { icon: <RotateCcw className="h-4 w-4" />, title: "উত্তর না গেলে খরচ নেই", body: "কোনো কারণে উত্তর গ্রাহকের কাছে না পৌঁছালে ক্রেডিট নিজে থেকেই ফেরত আসে।" },
              { icon: <UserRound className="h-4 w-4" />, title: "টিমের উত্তর ফ্রি", body: "চ্যাট নিজের হাতে নিয়ে যত খুশি উত্তর দিন — কোনো ক্রেডিট কাটে না।" },
              { icon: <BellRing className="h-4 w-4" />, title: "হঠাৎ থেমে যাওয়ার ভয় নেই", body: "ক্রেডিট কমে এলে ড্যাশবোর্ডে জানায়। শেষ হলে AI থামে, কিন্তু সব মেসেজ ইনবক্সে জমা থাকে।" },
            ].map((f) => (
              <div key={f.title} data-reveal className="rounded-3xl border border-white/[0.07] bg-white/[0.025] p-5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-brand-300">{f.icon}</span>
                <p className="mt-4 font-display text-lg font-bold text-white">{f.title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{f.body}</p>
              </div>
            ))}
          </div>
        </div>

        <div data-reveal className="mt-4 flex flex-col items-start justify-between gap-4 rounded-3xl border border-white/[0.07] bg-gradient-to-r from-brand-600/15 via-violet-600/10 to-transparent p-6 sm:flex-row sm:items-center sm:p-8">
          <div>
            <p className="font-display text-xl font-bold text-white">ফ্রি ক্রেডিটেই প্রথম অর্ডারগুলো নিন</p>
            <p className="mt-1 text-sm text-slate-400">কার্ড লাগবে না, সাবস্ক্রিপশনও না — পছন্দ না হলে এক সুইচে AI বন্ধ।</p>
          </div>
          <Button asChild size="lg" className="group h-12 shrink-0 rounded-xl bg-white px-6 text-base text-slate-900 hover:bg-brand-50">
            <Link href={home ?? "/register"}>
              {home ? "ড্যাশবোর্ড খুলুন" : "ফ্রি শুরু করুন"} <ArrowRight className="transition-transform group-hover:translate-x-1" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
