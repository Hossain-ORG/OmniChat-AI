"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { SectionHeading, toBn } from "./primitives";

export function Faq({ freeCredits }: { freeCredits: number }) {
  const items = [
    {
      q: "AI ভুল কিছু বলে ফেললে?",
      a: "AI উত্তর দেয় শুধু আপনার ক্যাটালগ আর সেটিংস থেকে — দাম বা স্টক নিজে বানায় না। যা জানে না, সেখানে টিমকে ডাকে। আর ইনবক্স থেকে যেকোনো চ্যাট এক ক্লিকে নিজের হাতে নিতে পারেন।",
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
      q: "খরচের হিসাবটা কীভাবে হয়?",
      a: `AI-এর প্রতিটা উত্তর গ্রাহকের কাছে পৌঁছালে ১ ক্রেডিট কাটে। শুরুতে ${toBn(freeCredits)} ক্রেডিট ফ্রি। উত্তর না পৌঁছালে ক্রেডিট ফেরত আসে, আর আপনার টিমের পাঠানো উত্তরে কোনো খরচ নেই।`,
    },
    {
      q: "ক্রেডিট শেষ হয়ে গেলে কী হয়?",
      a: "ক্রেডিট কমে এলে ড্যাশবোর্ডে সতর্কবার্তা দেখায়। পুরো শেষ হলে AI উত্তর দেওয়া থামায়, কিন্তু গ্রাহকের মেসেজ ইনবক্সে আসতেই থাকে — আপনি নিজে উত্তর দিতে পারবেন। রিচার্জ করলেই AI আবার চালু।",
    },
    {
      q: "অর্ডারগুলো কোথায় পাবো?",
      a: "ড্যাশবোর্ডের Orders পেজে — গ্রাহকের নাম, ফোন, ঠিকানা, প্রোডাক্ট, ডেলিভারি চার্জ আর মোট টাকাসহ। সেখান থেকেই কনফার্ম বা বাতিল করুন; বাতিল করলে স্টক নিজে থেকে ফেরত যায়।",
    },
    {
      q: "আমার ওয়েবসাইটে কীভাবে বসাবো?",
      a: "Channels পেজে আপনার দোকানের জন্য তৈরি এক লাইনের স্ক্রিপ্ট আছে। কপি করে সাইটের HTML-এ বসিয়ে দিন — নিচের কোণায় চ্যাট বাবল চলে আসবে, আপনার রং আর নামে।",
    },
    {
      q: "মাঝে মাঝে নিজে উত্তর দিতে চাই — সম্ভব?",
      a: "অবশ্যই। যেকোনো চ্যাটে ‘Human takeover’ চালু করলে সেই চ্যাটে AI থেমে যায়, আপনি ইনবক্স থেকে উত্তর দেন। কাজ শেষে বন্ধ করলেই AI আবার দায়িত্ব নেয়।",
    },
  ];
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section id="faq" className="relative scroll-mt-20 py-24 sm:py-32">
      <div className="container grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHeading
            eyebrow="FAQ"
            title="প্রশ্ন আছে?"
            accent="উত্তরও আছে।"
            description="এখানে না পেলে অ্যাকাউন্ট খুলে ড্যাশবোর্ড ঘুরে দেখুন — ফ্রি ক্রেডিটেই সব ফিচার চালিয়ে দেখা যায়।"
          />
        </div>
        <div className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
          {items.map((item, i) => {
            const isOpen = open === i;
            return (
              <div key={item.q} data-reveal>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`faq-${i}`}
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="flex w-full items-center justify-between gap-6 py-5 text-left font-display text-[17px] font-semibold text-white transition-colors hover:text-brand-200"
                >
                  {item.q}
                  <span
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all duration-300",
                      isOpen ? "rotate-45 border-brand-400/50 bg-brand-500/20 text-white" : "border-white/10 text-slate-400",
                    )}
                  >
                    <Plus className="h-4 w-4" />
                  </span>
                </button>
                <div
                  id={`faq-${i}`}
                  role="region"
                  className={cn("grid transition-[grid-template-rows,opacity] duration-500 ease-out", isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}
                >
                  <div className="overflow-hidden">
                    <p className="pb-5 pr-12 text-[15px] leading-relaxed text-slate-400">{item.a}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
