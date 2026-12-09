"use client";

import { useRef } from "react";
import { Check, Sparkles } from "lucide-react";
import { gsap, MOTION_OK, useGSAP } from "./gsap";
import { Bubble, SectionHeading } from "./primitives";

const INSTRUCTION = "গ্রাহককে ‘ভাইয়া/আপু’ বলে সম্বোধন করবে। ঈদ উপলক্ষে সব নেকব্যান্ডে ১০% ছাড়ের কথা জানাবে। অর্ডারের পর ধন্যবাদ দিতে ভুলবে না।";

const POINTS = [
  "নিজের ভাষায় লিখুন — কোনো কোড বা বিশেষ ফরম্যাট লাগে না",
  "ব্যবসার বর্ণনা, অফার, কথার ধরন — যা লিখবেন, AI সেটাই মানবে",
  "উত্তরের ভাষা বেছে নিন: অটো, বাংলা, Banglish বা English",
  "সেভ করলেই পরের মেসেজ থেকে নতুন নিয়ম চালু",
];

/** Split into user-perceived characters so Bangla vowel signs never appear detached while typing. */
function graphemes(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const seg = new Intl.Segmenter("bn", { granularity: "grapheme" });
    return Array.from(seg.segment(text), (s) => s.segment);
  }
  return text.split(" ").map((w, i, a) => (i < a.length - 1 ? `${w} ` : w));
}

export function TeachAi() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const target = root.current?.querySelector<HTMLElement>("[data-typing]");
        if (!target) return;
        const chars = graphemes(INSTRUCTION);
        const state = { n: 0 };
        target.textContent = "";
        const tl = gsap.timeline({ scrollTrigger: { trigger: target, start: "top 80%", once: true } });
        tl.to(state, {
          n: chars.length,
          duration: chars.length * 0.035,
          ease: "none",
          onUpdate: () => {
            target.textContent = chars.slice(0, Math.round(state.n)).join("");
          },
        })
          .fromTo("[data-teach-save]", { scale: 1 }, { scale: 0.94, duration: 0.12, yoyo: true, repeat: 1 })
          .fromTo("[data-teach-saved]", { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.4 })
          .fromTo("[data-teach-preview]", { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: "power3.out", stagger: 0.25 }, "+=0.2");
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} className="relative py-24 sm:py-32">
      <div className="container grid items-center gap-14 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
        <div>
          <SectionHeading
            eyebrow="Custom instructions"
            title="নতুন সেলসম্যানের মতো"
            accent="AI-কে বুঝিয়ে দিন"
            description="কীভাবে কথা বলবে, কী অফার চলছে, কোন কথা এড়িয়ে যাবে — সেটিংসের একটা ঘরে সাধারণ ভাষায় লিখে দিন।"
          />
          <ul className="mt-8 space-y-3">
            {POINTS.map((p) => (
              <li key={p} data-reveal className="flex gap-3 text-[15px] text-slate-300">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-500/15">
                  <Check className="h-3 w-3 text-brand-300" />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>

        <div data-reveal className="relative">
          <div aria-hidden className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-brand-600/20 via-transparent to-fuchsia-600/20 blur-2xl" />
          <div className="ring-gradient glass relative rounded-3xl p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-white">সেটিংস · AI নির্দেশনা</p>
              <span className="rounded-full bg-white/[0.06] px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-slate-400">Settings</span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {["অটো", "বাংলা", "Banglish", "English"].map((l, i) => (
                <span
                  key={l}
                  className={
                    i === 0
                      ? "rounded-lg border border-brand-400/50 bg-brand-500/15 px-3 py-2 text-center text-[12.5px] font-medium text-white"
                      : "rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-center text-[12.5px] text-slate-400"
                  }
                >
                  {l}
                </span>
              ))}
            </div>

            <label className="mt-5 block text-[12px] font-medium text-slate-400">AI-এর জন্য বিশেষ নির্দেশনা</label>
            <div className="mt-2 min-h-[104px] rounded-xl border border-white/10 bg-black/30 p-3.5 text-[13.5px] leading-relaxed text-slate-100">
              <span data-typing>{INSTRUCTION}</span>
              <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-blink bg-brand-300" />
            </div>

            <div className="mt-4 flex items-center justify-end gap-3">
              <span data-teach-saved className="flex items-center gap-1.5 text-[12px] text-emerald-300">
                <Check className="h-3.5 w-3.5" /> সেভ হয়েছে · এখন থেকে চালু
              </span>
              <span data-teach-save className="rounded-lg bg-gradient-to-r from-brand-500 to-violet-600 px-4 py-2 text-[13px] font-semibold text-white">
                সেভ করুন
              </span>
            </div>

            <div className="mt-5 space-y-2 rounded-2xl border border-white/[0.06] bg-[#0c0d1d] p-4">
              <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <Sparkles className="h-3 w-3 text-brand-300" /> পরের মেসেজেই যেমন উত্তর যাবে
              </p>
              <div data-teach-preview>
                <Bubble from="customer">Neckband er dam koto?</Bubble>
              </div>
              <div data-teach-preview>
                <Bubble from="ai">ভাইয়া, Wireless Neckband Pro এখন ঈদ অফারে ১০% ছাড়ে — মাত্র ৳১,৬৬৫ 🎉 নিতে চাইলে বলুন!</Bubble>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
