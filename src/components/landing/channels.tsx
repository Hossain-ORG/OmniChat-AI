"use client";

import { useRef } from "react";
import { Check, Globe, Sparkles } from "lucide-react";
import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { gsap, MOTION_OK, useGSAP } from "./gsap";
import { SectionHeading } from "./primitives";

const CHANNELS = [
  {
    name: "Messenger",
    body: "পেজের ইনবক্সে আসা প্রতিটা মেসেজের উত্তর",
    icon: <FacebookIcon className="h-5 w-5 text-[#1877F2]" />,
    tint: "from-sky-500/20",
  },
  {
    name: "Instagram",
    body: "DM-এর উত্তর একই ক্যাটালগ আর নিয়ম থেকে",
    icon: <InstagramIcon className="h-5 w-5 text-pink-400" />,
    tint: "from-pink-500/20",
  },
  {
    name: "ওয়েবসাইট চ্যাট",
    body: "এক লাইনের স্ক্রিপ্টে আপনার সাইটে চ্যাট বাবল",
    icon: <Globe className="h-5 w-5 text-brand-300" />,
    tint: "from-brand-500/25",
  },
];

// Paths in a 200×300 box: from the three cards (left, y = 50/150/250) into the core (right, y = 150).
const PATHS = ["M0 50 C 110 50, 90 150, 200 150", "M0 150 C 100 150, 100 150, 200 150", "M0 250 C 110 250, 90 150, 200 150"];

export function Channels() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const tl = gsap.timeline({ scrollTrigger: { trigger: "[data-conv]", start: "top 82%", once: true } });
        tl.fromTo("[data-conv-card]", { autoAlpha: 0, x: -40 }, { autoAlpha: 1, x: 0, duration: 0.6, stagger: 0.08, ease: "power3.out" })
          .fromTo("[data-conv-line]", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.8, stagger: 0.08, ease: "power2.inOut" }, "-=0.35")
          .fromTo("[data-conv-core]", { autoAlpha: 0, scale: 0.9 }, { autoAlpha: 1, scale: 1, duration: 0.7, ease: "back.out(1.6)" }, "-=0.45")
          .fromTo("[data-conv-point]", { autoAlpha: 0, x: 16 }, { autoAlpha: 1, x: 0, duration: 0.45, stagger: 0.07 }, "-=0.45")
          .add(() => {
            gsap.fromTo("[data-conv-pulse]", { strokeDashoffset: 0.1 }, { strokeDashoffset: -1, duration: 2.2, ease: "none", repeat: -1, stagger: 0.55 });
          });
        gsap.to("[data-orb]", { rotate: 360, duration: 18, ease: "none", repeat: -1 });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} className="relative py-24 sm:py-32">
      <div className="container">
        <SectionHeading
          eyebrow="Omnichannel"
          title="তিন দিক থেকে আসা গ্রাহক,"
          accent="সামলায় একই AI"
          description="প্রতিটা চ্যানেলে একই ক্যাটালগ, একই দাম, একই নিয়ম। গ্রাহক যেখান থেকেই লিখুক, উত্তর আসে আপনার দোকানের মতো করেই — আর সব কথা জমা হয় এক ইনবক্সে।"
        />

        <div data-conv className="mt-16 grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_200px_minmax(0,0.95fr)] lg:gap-0">
          <div className="space-y-4">
            {CHANNELS.map((c) => (
              <div
                key={c.name}
                data-conv-card
                className={`glass group flex items-center gap-4 rounded-2xl bg-gradient-to-r ${c.tint} to-transparent p-4 transition-transform duration-300 hover:-translate-y-0.5 sm:p-5`}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5">{c.icon}</span>
                <div className="min-w-0">
                  <p className="font-semibold text-white">{c.name}</p>
                  <p className="text-sm text-slate-400">{c.body}</p>
                </div>
                <span className="ml-auto hidden items-center gap-1.5 rounded-full bg-emerald-400/10 px-2.5 py-1 text-[11px] text-emerald-300 sm:flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> কানেক্টেড
                </span>
              </div>
            ))}
          </div>

          <svg viewBox="0 0 200 300" preserveAspectRatio="none" className="hidden h-[300px] w-full lg:block" aria-hidden>
            <defs>
              <linearGradient id="conv-grad" x1="0" x2="1">
                <stop offset="0" stopColor="#818cf8" stopOpacity="0.15" />
                <stop offset="1" stopColor="#c084fc" stopOpacity="0.7" />
              </linearGradient>
            </defs>
            {PATHS.map((d, i) => (
              <g key={i}>
                <path data-conv-line d={d} pathLength={1} strokeDasharray="1" fill="none" stroke="url(#conv-grad)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                <path
                  data-conv-pulse
                  d={d}
                  pathLength={1}
                  strokeDasharray="0.1 2"
                  strokeDashoffset="0.1"
                  fill="none"
                  stroke="#e0e7ff"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  className="drop-shadow-[0_0_6px_rgb(165_180_252)]"
                />
              </g>
            ))}
          </svg>

          <div data-conv-core className="ring-gradient glass rounded-3xl p-6 sm:p-8">
            <div className="flex items-center gap-4">
              <div className="relative flex h-14 w-14 items-center justify-center">
                <div data-orb className="absolute inset-0 rounded-2xl bg-[conic-gradient(from_0deg,#6366f1,#c084fc,#f0abfc,#38bdf8,#6366f1)] opacity-90 blur-[2px]" />
                <div className="relative flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#0b0c20]">
                  <Sparkles className="h-5 w-5 text-brand-200" />
                </div>
              </div>
              <div>
                <p className="font-display text-xl font-bold text-white">একটাই AI এজেন্ট</p>
                <p className="text-sm text-slate-400">আপনার দোকানের হয়ে কথা বলে</p>
              </div>
            </div>
            <ul className="mt-6 divide-y divide-white/[0.06]">
              {[
                "একই ক্যাটালগ, একই দাম, একই নিয়ম — সব চ্যানেলে",
                "প্রতিটা গ্রাহকের আগের কথা মনে রেখে উত্তর দেয়",
                "বাংলা, Banglish বা English — অটো, নাকি আপনি ঠিক করে দেন",
                "ওয়েবসাইটের চ্যাট বাবলের রং আর নাম আপনার ব্র্যান্ডে",
              ].map((t) => (
                <li key={t} data-conv-point className="flex gap-3 py-3 text-sm text-slate-300">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" />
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
