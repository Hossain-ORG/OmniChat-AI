"use client";

import { useRef, useState } from "react";
import { Bot, Hand, UserRound } from "lucide-react";
import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { cn } from "@/lib/utils";
import { gsap, MOTION_OK, useGSAP } from "./gsap";
import { Bubble, SectionHeading, toBn } from "./primitives";

const POINTS = [
  "গ্রাহক অভিযোগ করলে, রেগে গেলে বা মানুষ চাইলে AI নিজেই টিমকে ডাকে — কারণসহ",
  "ডাক পড়লে সেই চ্যাটে AI সাথে সাথে থেমে যায়, গ্রাহককে জানিয়ে দেয় টিম আসছে",
  "এক ক্লিকে যেকোনো চ্যাট নিজের হাতে নিন — উত্তর যায় সরাসরি Messenger বা Instagram-এ",
  "কাজ শেষে এক টগলে চ্যাট আবার AI-এর হাতে, আপনার উত্তরগুলোও সে মনে রাখে",
  "অপঠিত মেসেজ আলাদা করে গোনা থাকে — কিছুই চোখ এড়ায় না",
];

/**
 * Frames: 0 AI is handling · 1 AI asks for a human (reason logged) · 2 team takes over · 3 team replies · 4 handed back to AI
 */
const FRAME_TIMES = [0, 1.8, 4, 5.6, 8.2];
const LOOP = 11;

export function Handoff() {
  const root = useRef<HTMLElement>(null);
  // Static fallback shows the most informative frame.
  const [frame, setFrame] = useState(3);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const tl = gsap.timeline({ repeat: -1, paused: true });
        FRAME_TIMES.forEach((t, i) => tl.call(() => setFrame(i), undefined, t));
        tl.to({}, { duration: LOOP - FRAME_TIMES[FRAME_TIMES.length - 1] }, FRAME_TIMES[FRAME_TIMES.length - 1]);
        setFrame(0);
        gsap.timeline({
          scrollTrigger: {
            trigger: "[data-handoff]",
            start: "top 70%",
            end: "bottom 20%",
            onToggle: (self) => (self.isActive ? tl.play() : tl.pause()),
          },
        });
        return () => setFrame(3);
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  const needsHuman = frame >= 1 && frame <= 3;
  const takeover = frame === 2 || frame === 3;

  return (
    <section ref={root} className="relative py-24 sm:py-32">
      <div className="container grid items-center gap-14 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        {/* Inbox mock */}
        <div data-handoff data-reveal className="glass order-last overflow-hidden rounded-3xl lg:order-first">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
            <p className="text-sm font-semibold text-white">ইনবক্স</p>
            <span className="font-mono text-[10.5px] uppercase tracking-widest text-slate-500">Rakib&apos;s Gadget Hub</span>
          </div>
          <div className="grid sm:grid-cols-[210px_1fr]">
            {/* Conversation list */}
            <div className="hidden border-r border-white/[0.06] p-2 sm:block">
              <div className={cn("rounded-xl p-3 transition-colors duration-500", needsHuman ? "bg-amber-400/[0.08]" : "bg-white/[0.05]")}>
                <div className="flex items-center gap-2">
                  <FacebookIcon className="h-3.5 w-3.5 text-[#1877F2]" />
                  <span className="truncate text-[13px] font-semibold text-white">Mehedi Hasan</span>
                  {needsHuman ? (
                    <span className="ml-auto rounded-full bg-amber-400 px-1.5 font-bn-num text-[10px] font-bold text-amber-950">{toBn(1)}</span>
                  ) : null}
                </div>
                <p className="mt-1 truncate text-[11.5px] text-slate-400">vai parcel er box venge geche…</p>
                <span
                  className={cn(
                    "mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors duration-500",
                    needsHuman ? "bg-amber-400/15 text-amber-300" : "bg-brand-500/15 text-brand-200",
                  )}
                >
                  {needsHuman ? <Hand className="h-3 w-3" /> : <Bot className="h-3 w-3" />}
                  {needsHuman ? "মানুষ দরকার" : "AI চালাচ্ছে"}
                </span>
              </div>
              {[
                { name: "Farhana Akter", text: "Order ta kobe pabo?", ig: true },
                { name: "Arif Chowdhury", text: "Smart Watch S9 er dam?", ig: false },
              ].map((c) => (
                <div key={c.name} className="rounded-xl p-3 opacity-60">
                  <div className="flex items-center gap-2">
                    {c.ig ? <InstagramIcon className="h-3.5 w-3.5 text-pink-400" /> : <FacebookIcon className="h-3.5 w-3.5 text-[#1877F2]" />}
                    <span className="truncate text-[13px] font-medium text-slate-200">{c.name}</span>
                  </div>
                  <p className="mt-1 truncate text-[11.5px] text-slate-500">{c.text}</p>
                </div>
              ))}
            </div>

            {/* Thread */}
            <div className="flex min-h-[420px] flex-col">
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-white">MH</span>
                  <div>
                    <p className="text-[13px] font-semibold text-white">Mehedi Hasan</p>
                    <p className="text-[11px] text-slate-500">Messenger</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <span className="hidden sm:inline">Human takeover</span>
                  <span className={cn("relative h-5 w-9 rounded-full transition-colors duration-300", takeover ? "bg-amber-400" : "bg-white/15")}>
                    <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all duration-300", takeover ? "left-[18px]" : "left-0.5")} />
                  </span>
                </div>
              </div>

              <div className="flex-1 space-y-2.5 p-4">
                <Bubble from="customer">vai parcel paisi, kintu box ta venge geche 😞 exchange kora jabe?</Bubble>
                <div className={cn("space-y-2.5 transition-all duration-500", frame >= 1 ? "opacity-100" : "translate-y-2 opacity-0")}>
                  <Bubble from="ai">দুঃখিত ভাইয়া! আমাদের টিমের একজন এখনই আপনার সাথে কথা বলবে 🙏</Bubble>
                  <div className="flex justify-center">
                    <span className="rounded-full border border-amber-400/25 bg-amber-400/10 px-3 py-1 text-[11px] text-amber-200">
                      AI টিমকে ডেকেছে · কারণ: পার্সেল ক্ষতিগ্রস্ত, এক্সচেঞ্জ চান
                    </span>
                  </div>
                </div>
                <div className={cn("flex justify-center transition-all duration-500", frame >= 2 ? "opacity-100" : "opacity-0")}>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1 text-[11px] text-slate-300">
                    <UserRound className="h-3 w-3" /> নুসরাত চ্যাটটা নিয়েছেন — AI থেমে আছে
                  </span>
                </div>
                <div className={cn("transition-all duration-500", frame >= 3 ? "opacity-100" : "translate-y-2 opacity-0")}>
                  <Bubble from="agent">ভাইয়া, ভাঙা বক্সের একটা ছবি পাঠান — কালকেই নতুন একটা পাঠিয়ে দিচ্ছি, কোনো চার্জ লাগবে না।</Bubble>
                </div>
                <div className={cn("flex justify-center transition-all duration-500", frame >= 4 ? "opacity-100" : "opacity-0")}>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-500/15 px-3 py-1 text-[11px] text-brand-200">
                    <Bot className="h-3 w-3" /> চ্যাট আবার AI-এর হাতে
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Copy */}
        <div>
          <SectionHeading
            eyebrow="Human in the loop"
            title="জটিল চ্যাটে AI"
            accent="টিমকে ডেকে নেয়"
            description="সব কথা AI-কে দিয়ে হয় না — আর সেটা AI নিজেই বোঝে। অভিযোগ, রিটার্ন বা বিশেষ অনুরোধ এলে চ্যাটটা আপনার টিমের হাতে তুলে দেয়।"
          />
          <ol className="mt-8 divide-y divide-white/[0.06] border-y border-white/[0.06]">
            {POINTS.map((p, i) => (
              <li key={p} data-reveal className="flex gap-4 py-3.5 text-[15px] text-slate-300">
                <span className="font-mono text-xs leading-6 text-slate-500">{String(i + 1).padStart(2, "0")}</span>
                {p}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
