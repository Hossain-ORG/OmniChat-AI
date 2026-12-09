"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Package } from "lucide-react";
import { cn } from "@/lib/utils";
import { gsap, MOTION_OK, ScrollTrigger, useGSAP } from "./gsap";
import { Bubble, OrderCard, PhoneFrame, ProductCard, SectionHeading, toBn } from "./primitives";

const STEPS = [
  {
    title: "দাম, স্টক, সাইজ — সব আপনার ক্যাটালগ থেকে",
    body: "AI শুধু আপনার প্রোডাক্ট লিস্ট থেকে উত্তর দেয় — দাম কখনো নিজে থেকে বানায় না। কোনটা স্টকে আছে, কোন সাইজ বা রং পাওয়া যায়, সেটাও ঠিকঠাক বলে।",
    chip: "ক্যাটালগ → সঠিক দাম আর স্টক",
  },
  {
    title: "গ্রাহক যেভাবে লেখে, সেভাবেই বোঝে",
    body: "Banglish, বাংলা বা English — বানান এলোমেলো হলেও বোঝে। উত্তর দেয় আপনার বেছে নেওয়া ভাষায়, অথবা অটো মোডে গ্রাহকের ভাষা মিলিয়ে।",
    chip: "অটো · বাংলা · Banglish · English",
  },
  {
    title: "ডেলিভারি চার্জ নিজেই হিসাব করে",
    body: "ঢাকার ভিতরে না বাইরে — ঠিকানা দেখে আপনার সেট করা চার্জ যোগ করে। পেমেন্ট আর রিটার্ন পলিসিও বলে ঠিক আপনার কথামতো।",
    chip: "ঢাকার ভিতরে ৳৬০ · বাইরে ৳১২০",
  },
  {
    title: "নাম, ফোন, ঠিকানা — গুছিয়ে নেয়",
    body: "অর্ডারের আগে দরকারি সব তথ্য এক মেসেজে চেয়ে নেয়, কিছু বাদ পড়লে আবার জিজ্ঞেস করে। কিছুই আন্দাজে বসায় না।",
    chip: "নাম → ১১ ডিজিটের ফোন → পুরো ঠিকানা",
  },
  {
    title: "অর্ডার কনফার্ম — সাথে সাথে ড্যাশবোর্ডে",
    body: "গ্রাহক পায় অর্ডার নম্বর আর পুরো হিসাব। আপনার Orders পেজে নতুন অর্ডার হাজির, স্টক নিজে থেকেই কমে যায় — আপনি শুধু প্যাক করে পাঠান।",
    chip: "অর্ডার #১০৫৭ → ড্যাশবোর্ড · স্টক আপডেট",
  },
] as const;

type Msg = { step: number; node: React.ReactNode };

const MESSAGES: Msg[] = [
  { step: 0, node: <Bubble from="customer">apu ei kurti ta koto? L size ase?</Bubble> },
  {
    step: 0,
    node: (
      <div className="space-y-2">
        <Bubble from="ai">Embroidered Cotton Kurti — ৳১,৪৫০ 🌸 M, L আর XL সাইজ স্টকে আছে।</Bubble>
        <div className="pl-1">
          <ProductCard name="Embroidered Cotton Kurti" price="৳১,৪৫০" stock="L · স্টকে" hue="from-pink-500/30 to-violet-500/30" />
        </div>
      </div>
    ),
  },
  { step: 1, node: <Bubble from="customer">L ta nibo. color ki ki ase?</Bubble> },
  { step: 1, node: <Bubble from="ai">L সাইজে মেরুন আর অফ-হোয়াইট আছে আপু। কোনটা রাখবো?</Bubble> },
  { step: 2, node: <Bubble from="customer">maroon. Chattogram e delivery charge koto?</Bubble> },
  { step: 2, node: <Bubble from="ai">ঢাকার বাইরে ডেলিভারি চার্জ ৳১২০। ক্যাশ অন ডেলিভারি করা যাবে ✅</Bubble> },
  { step: 3, node: <Bubble from="ai">অর্ডার কনফার্ম করতে আপনার নাম, ফোন নম্বর আর পুরো ঠিকানা দিন।</Bubble> },
  { step: 3, node: <Bubble from="customer">Sadia Islam, 01712-998877, House 12, Agrabad, Chattogram</Bubble> },
  {
    step: 4,
    node: (
      <OrderCard
        number="#১০৫৭"
        lines={[
          { label: "Cotton Kurti (L, মেরুন) × ১", amount: "৳১,৪৫০" },
          { label: "ডেলিভারি (ঢাকার বাইরে)", amount: "৳১২০" },
        ]}
        total="৳১,৫৭০"
      />
    ),
  },
];

export function OrderStory() {
  const root = useRef<HTMLElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  // null = static mode (no JS, small screens, reduced motion): every step and the full conversation are shown.
  const [step, setStep] = useState<number | null>(null);
  const active = step ?? STEPS.length - 1;

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(`${MOTION_OK} and (min-width: 1024px)`, () => {
        setStep(0);
        gsap.utils.toArray<HTMLElement>("[data-story-step]", root.current).forEach((el, i) => {
          ScrollTrigger.create({
            trigger: el,
            start: "top 55%",
            end: "bottom 55%",
            onToggle: (self) => {
              if (self.isActive) setStep(i);
            },
          });
        });
        gsap.fromTo(
          "[data-story-rail]",
          { scaleY: 0 },
          { scaleY: 1, ease: "none", scrollTrigger: { trigger: "[data-story-steps]", start: "top 55%", end: "bottom 55%", scrub: true } },
        );
        return () => setStep(null);
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  // Keep the newest visible message in view inside the phone.
  useLayoutEffect(() => {
    const vp = viewport.current;
    const tr = track.current;
    if (!vp || !tr) return;
    const visible = tr.querySelectorAll<HTMLElement>(`[data-msg-step]`);
    let last: HTMLElement | null = null;
    visible.forEach((el) => {
      if (Number(el.dataset.msgStep) <= active) last = el;
    });
    const el = last as HTMLElement | null;
    const offset = el ? Math.min(0, vp.clientHeight - (el.offsetTop + el.offsetHeight) - 16) : 0;
    tr.style.transform = `translateY(${offset}px)`;
  }, [active]);

  return (
    <section id="how" ref={root} className="relative scroll-mt-20 py-24 sm:py-32">
      <div className="container">
        <SectionHeading
          eyebrow="Live walkthrough"
          title="স্ক্রল করুন, দেখুন কীভাবে"
          accent="একটা চ্যাট অর্ডার হয়ে যায়"
          description="পাশের ফোনে Nadia’s Boutique-এর একটা Instagram চ্যাট। প্রতিটা ধাপে AI কী করছে, বাঁ দিকে লেখা আছে।"
        />

        <div className="mt-14 grid gap-12 lg:mt-4 lg:grid-cols-[1fr_400px] lg:gap-16">
          {/* Steps */}
          <div data-story-steps className="relative lg:pb-[20vh] lg:pt-[18vh]">
            <div aria-hidden className="absolute bottom-[20vh] left-[15px] top-[18vh] hidden w-px bg-white/[0.08] lg:block">
              <div data-story-rail className="h-full w-full origin-top bg-gradient-to-b from-brand-400 via-violet-400 to-fuchsia-400" />
            </div>
            <ol className="space-y-10 lg:space-y-0">
              {STEPS.map((s, i) => (
                <li
                  key={s.title}
                  data-story-step
                  className={cn(
                    "relative transition-opacity duration-500 lg:flex lg:min-h-[62vh] lg:items-center lg:pl-14",
                    step !== null && i !== step && "lg:opacity-30",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "absolute left-0 top-1/2 hidden h-[31px] w-[31px] -translate-y-1/2 items-center justify-center rounded-full border font-bn-num text-xs transition-all duration-500 lg:flex",
                      i <= active ? "border-brand-400/60 bg-brand-500/20 text-white shadow-[0_0_20px_rgb(99_102_241/0.6)]" : "border-white/10 bg-[#0a0b1e] text-slate-500",
                    )}
                  >
                    {toBn(i + 1)}
                  </span>
                  <div>
                    <p className="font-mono text-xs text-slate-500">
                      <span className="text-brand-300">{toBn(String(i + 1).padStart(2, "0"))}</span> / {toBn(String(STEPS.length).padStart(2, "0"))}
                    </p>
                    <h3 className="mt-3 font-display text-2xl font-bold text-white sm:text-3xl">{s.title}</h3>
                    <p className="mt-3 max-w-lg text-base leading-relaxed text-slate-400">{s.body}</p>
                    <span className="mt-5 inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[13px] text-slate-200">
                      <span className="h-1.5 w-1.5 rounded-full bg-brand-400" />
                      {s.chip}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Sticky phone */}
          <div className="relative">
            <div className="lg:sticky lg:top-[calc(50vh-300px)]">
              <div className="relative mx-auto w-fit">
                <div aria-hidden className="absolute -inset-10 rounded-full bg-violet-600/20 blur-3xl" />
                <PhoneFrame title="Nadia's Boutique" initials="NB" channel="instagram" subtitle="Instagram · অ্যাক্টিভ">
                  <div ref={viewport} className="absolute inset-0 overflow-hidden px-3 pt-3">
                    <div ref={track} className="space-y-2.5 transition-transform duration-700 ease-out">
                      <p className="text-center text-[10px] text-slate-500">আজ দুপুর ২:১৪</p>
                      {MESSAGES.map((m, i) => (
                        <div
                          key={i}
                          data-msg-step={m.step}
                          className={cn(
                            "transition-all duration-500 ease-out",
                            m.step <= active ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0",
                          )}
                        >
                          {m.node}
                        </div>
                      ))}
                    </div>
                  </div>
                </PhoneFrame>

                {/* Dashboard toast that lands when the order is booked */}
                <div
                  className={cn(
                    "glass absolute -left-4 bottom-36 w-56 rounded-2xl p-3.5 transition-all duration-700 ease-out sm:-left-48",
                    active === STEPS.length - 1 ? "translate-y-0 scale-100 opacity-100" : "pointer-events-none translate-y-6 scale-95 opacity-0",
                  )}
                >
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <Package className="h-3.5 w-3.5 text-brand-300" /> ড্যাশবোর্ড · Orders
                  </div>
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
