"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { AtSign, Ban, BadgeCheck, Coins, Globe2, History, ListChecks, MessageCircle, MoreHorizontal, PenLine, Send, Share2, ThumbsUp } from "lucide-react";
import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { CREDIT_COSTS } from "@/lib/credit-costs";
import { cn } from "@/lib/utils";
import { gsap, MOTION_OK, useGSAP } from "./gsap";
import { Glow, SectionHead, toBn } from "./ui";

const STEPS = [
  { icon: MessageCircle, title: "কেউ পোস্টে কমেন্ট করল", body: "“dam koto?”, “details plz”, “L size ase?”: Facebook বা Instagram-এর যেকোনো পোস্টে।" },
  { icon: AtSign, title: "কমেন্টে নাম ধরে উত্তর", body: "ছোট্ট, ভদ্র পাবলিক রিপ্লাই, গ্রাহকের নাম দিয়ে শুরু। Instagram-এ @username দিয়ে।" },
  { icon: Send, title: "ইনবক্সে পুরো তথ্য", body: "Messenger বা Instagram DM-এ দাম, স্টক, সাইজ-রং আর ডেলিভারি চার্জ, আপনার ক্যাটালগ থেকে।" },
  { icon: BadgeCheck, title: "চ্যাটেই অর্ডার", body: "গ্রাহক ইনবক্সে উত্তর দিলে AI কমেন্টের কথা মনে রেখে কথা চালায়, তারপর অর্ডার বুক করে।" },
];

const POINTS = [
  { icon: PenLine, text: "চাইলে নিজের ফিক্সড রিপ্লাই: “{name}, ইনবক্স চেক করুন ✅”। {name}-এর জায়গায় গ্রাহকের নাম বসে।" },
  { icon: Ban, text: "স্প্যাম, গালাগালি আর শুধু বন্ধুকে ট্যাগ করা কমেন্ট AI নিজেই এড়িয়ে যায়, ক্রেডিটও কাটে না।" },
  { icon: ListChecks, text: "পাবলিক রিপ্লাই আর ইনবক্স মেসেজ আলাদা করে চালু বা বন্ধ করা যায়।" },
  { icon: History, text: "Comments পেজে প্রতিটা কমেন্ট, কী উত্তর গেল আর তার চ্যাটের লিংক।" },
  { icon: Coins, text: `পাবলিক রিপ্লাই আর ইনবক্স মেসেজ মিলিয়ে প্রতি কমেন্টে মাত্র ${toBn(CREDIT_COSTS.TEXT)} ক্রেডিট।` },
];

export function CommentsFeature() {
  const root = useRef<HTMLElement>(null);
  const [step, setStep] = useState(3); // static fallback: everything visible

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const q = gsap.utils.selector(root);
        gsap.set([q("[data-c-comment]"), q("[data-c-reply]"), q("[data-c-dm]")], { autoAlpha: 0 });
        gsap.set(q("[data-c-typing]"), { autoAlpha: 0 });
        setStep(-1);

        const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.8, paused: true });
        tl.call(() => setStep(0))
          .fromTo(q("[data-c-comment]"), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: "back.out(1.6)" })
          .to({}, { duration: 0.8 })
          .to(q("[data-c-typing]"), { autoAlpha: 1, duration: 0.25 })
          .to({}, { duration: 1.1 })
          .to(q("[data-c-typing]"), { autoAlpha: 0, duration: 0.15 })
          .call(() => setStep(1))
          .fromTo(q("[data-c-reply]"), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: "back.out(1.6)" })
          .fromTo(q("[data-c-name]"), { backgroundSize: "0% 100%" }, { backgroundSize: "100% 100%", duration: 0.6 }, "-=0.2")
          .to({}, { duration: 1 })
          .call(() => setStep(2))
          .fromTo(q("[data-c-dm]"), { autoAlpha: 0, x: 60, rotate: 6 }, { autoAlpha: 1, x: 0, rotate: -2, duration: 0.9, ease: "expo.out" })
          .to({}, { duration: 1.4 })
          .call(() => setStep(3))
          .to({}, { duration: 2.6 })
          .to([q("[data-c-comment]"), q("[data-c-reply]"), q("[data-c-dm]")], { autoAlpha: 0, duration: 0.5 })
          .call(() => setStep(-1));

        gsap.timeline({
          scrollTrigger: { trigger: q("[data-c-stage]")[0], start: "top 75%", end: "bottom 15%", onToggle: (s) => (s.isActive ? tl.play() : tl.pause()) },
        });
        return () => setStep(3);
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section id="comments" ref={root} className="relative scroll-mt-28 py-16 sm:py-20">
      <Glow className="left-1/2 top-40 h-[500px] w-[700px] -translate-x-1/2 bg-[#7B3CFF]/15" />
      <div className="container relative">
        <SectionHead
          kicker="কমেন্ট অটো-রিপ্লাই"
          title="পোস্টের প্রতিটা কমেন্ট"
          accent="এখন সম্ভাব্য অর্ডার"
          description="বুস্ট করা পোস্টে শত শত “দাম কত?” আসে, উত্তর না পেলে গ্রাহক চলে যায়। Aialap প্রতিটা কমেন্টে সাথে সাথে নাম ধরে উত্তর দেয়, আর পুরো তথ্য পাঠায় ইনবক্সে, যেখানে অর্ডার হয়।"
        />

        <div data-c-stage className="mt-12 grid items-center gap-14 lg:grid-cols-[1fr_1.05fr]">
          {/* Steps, synced with the animation */}
          <ol className="space-y-3">
            {STEPS.map((s, i) => {
              const active = i <= step;
              return (
                <li
                  key={s.title}
                  data-reveal
                  className={cn(
                    "relative flex gap-4 rounded-2xl border p-4 transition-all duration-500",
                    i === step ? "border-white/15 bg-white/[0.06]" : "border-white/[0.05] bg-white/[0.015]",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-all duration-500",
                      active ? "hm-grad-bg text-white shadow-[0_8px_24px_-8px_rgb(0_125_249/0.9)]" : "bg-white/[0.06] text-slate-500",
                    )}
                  >
                    <s.icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className={cn("font-display text-[17px] font-bold transition-colors duration-500", active ? "text-white" : "text-slate-400")}>
                      <span className="mr-2 font-bn-num text-slate-500">{toBn(i + 1)}.</span>
                      {s.title}
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-400">{s.body}</p>
                  </div>
                </li>
              );
            })}
          </ol>

          {/* Facebook post (dark mode) */}
          <div className="relative pb-20 sm:pb-8">
            <div data-reveal className="overflow-hidden rounded-2xl border border-white/10 bg-[#242526] shadow-[0_40px_100px_-30px_rgb(0_0_0/0.9)]">
              <div className="flex items-center gap-3 px-4 pt-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#111] text-[13px] font-bold text-white ring-2 ring-[#0A7CFF]">NB</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-[#E4E6EB]">Nadia&apos;s Boutique</p>
                  <p className="flex items-center gap-1 text-[12px] text-[#B0B3B8]">
                    Sponsored · <Globe2 className="h-3 w-3" />
                  </p>
                </div>
                <MoreHorizontal className="h-5 w-5 text-[#B0B3B8]" />
              </div>
              <p className="px-4 pt-3 text-[15px] text-[#E4E6EB]">ঈদ কালেকশন এসে গেছে 🌸 Embroidered Cotton Kurti, M · L · XL সাইজে।</p>
              <div className="relative mt-3 h-64 overflow-hidden bg-[#2a2420]">
                {/* Photo: Zayed Ahmed Zadu on Unsplash (unsplash.com/photos/e_Ha_TxDlG0), Unsplash License */}
                <Image
                  src="/home/kurti.jpg"
                  alt="হলুদ এমব্রয়ডারি করা কটন কুর্তি"
                  fill
                  sizes="(min-width: 1024px) 560px, 100vw"
                  className="object-cover object-[center_8%]"
                />
                <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/50 to-transparent" />
                <div className="absolute bottom-4 left-4 rounded-lg bg-black/40 px-3 py-1.5 text-[13px] font-semibold text-white backdrop-blur">Cotton Kurti · নতুন</div>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5 text-[13px] text-[#B0B3B8]">
                <span className="flex items-center gap-1.5">
                  <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#0A7CFF]">
                    <ThumbsUp className="h-2.5 w-2.5 text-white" fill="white" />
                  </span>
                  ১.২ হাজার
                </span>
                <span>৩৪৮টি কমেন্ট</span>
              </div>
              <div className="mx-4 flex justify-around border-y border-white/[0.08] py-1.5 text-[13.5px] font-semibold text-[#B0B3B8]">
                <span className="flex items-center gap-2 py-1">
                  <ThumbsUp className="h-4 w-4" /> Like
                </span>
                <span className="flex items-center gap-2 py-1">
                  <MessageCircle className="h-4 w-4" /> Comment
                </span>
                <span className="flex items-center gap-2 py-1">
                  <Share2 className="h-4 w-4" /> Share
                </span>
              </div>

              <div className="space-y-2 px-4 pb-4 pt-3">
                <div data-c-comment className="flex gap-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f0b6a0] text-[11px] font-bold text-black">SI</span>
                  <div>
                    <div className="rounded-2xl bg-[#3A3B3C] px-3 py-2">
                      <p className="text-[13px] font-semibold text-[#E4E6EB]">Sadia Islam</p>
                      <p className="text-[14px] text-[#E4E6EB]">apu L size ase? price koto?</p>
                    </div>
                    <p className="mt-1 pl-3 text-[12px] font-semibold text-[#B0B3B8]">এইমাত্র · Like · Reply</p>
                  </div>
                </div>

                <div className="relative">
                <div data-c-typing className="invisible absolute left-10 top-0 flex items-center gap-2 text-[12px] text-[#B0B3B8]">
                  <span className="flex gap-1 rounded-full bg-[#3A3B3C] px-3 py-2">
                    {[0, 1, 2].map((i) => (
                      <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#B0B3B8]" style={{ animationDelay: `${i * 150}ms` }} />
                    ))}
                  </span>
                  Nadia&apos;s Boutique লিখছে…
                </div>

                <div data-c-reply className="ml-10 flex gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#111] text-[10px] font-bold text-white ring-1 ring-[#0A7CFF]">NB</span>
                  <div>
                    <div className="rounded-2xl bg-[#3A3B3C] px-3 py-2">
                      <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[#E4E6EB]">
                        Nadia&apos;s Boutique
                        <span className="hm-grad-bg rounded px-1 text-[9px] font-bold uppercase text-white">AI</span>
                      </p>
                      <p className="text-[14px] text-[#E4E6EB]">
                        <span
                          data-c-name
                          className="rounded bg-[linear-gradient(#0A7CFF55,#0A7CFF55)] bg-no-repeat px-0.5 font-semibold text-[#4aa3ff]"
                          style={{ backgroundSize: "100% 100%" }}
                        >
                          Sadia আপু,
                        </span>{" "}
                        L সাইজ আছে! দাম আর ডেলিভারির সব তথ্য আপনার ইনবক্সে পাঠিয়েছি ✅
                      </p>
                    </div>
                    <p className="mt-1 pl-3 text-[12px] font-semibold text-[#B0B3B8]">এইমাত্র · Like · Reply</p>
                  </div>
                </div>
                </div>
              </div>
            </div>

            {/* Messenger notification */}
            <div data-c-dm className="absolute right-2 top-[170px] w-[300px] sm:-right-8 lg:-right-10">
              <div className="rounded-2xl border border-white/15 bg-[#1c1d22]/95 p-3.5 shadow-[0_30px_80px_-20px_rgb(10_124_255/0.6)] backdrop-blur-xl">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#0A7CFF] to-[#A033FF]">
                    <Send className="h-3 w-3 text-white" />
                  </span>
                  <p className="text-[12px] font-semibold text-white">Messenger</p>
                  <p className="ml-auto text-[11px] text-slate-500">এইমাত্র</p>
                </div>
                <p className="mt-2 text-[13px] font-semibold text-white">Nadia&apos;s Boutique → Sadia Islam</p>
                <p className="mt-1 text-[13px] leading-relaxed text-slate-300">
                  আপু, কমেন্টের জন্য ধন্যবাদ! Cotton Kurti ৳১,৪৫০, L সাইজ স্টকে আছে। চট্টগ্রামে ডেলিভারি ৳১২০। অর্ডার করতে নাম, ফোন আর ঠিকানা দিন 🌸
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Extra points + comments log */}
        <div className="mt-14 grid gap-6 lg:grid-cols-[1fr_1fr]">
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {POINTS.map((p) => (
              <li key={p.text} data-reveal className="flex gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 text-[14.5px] leading-relaxed text-slate-300">
                <p.icon className="mt-0.5 h-5 w-5 shrink-0 text-[#9b1cff]" />
                {p.text}
              </li>
            ))}
          </ul>

          <div data-reveal className="hm-card hm-ring self-start overflow-hidden rounded-3xl">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
              <p className="text-sm font-semibold text-white">ড্যাশবোর্ড · Comments</p>
              <span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] text-slate-400">আজ ৪৩টা কমেন্ট</span>
            </div>
            <ul className="divide-y divide-white/[0.05]">
              {[
                { who: "Tanvir Ahmed", icon: <FacebookIcon className="h-4 w-4 text-[#0A7CFF]" />, text: "dam koto?", status: "উত্তর গেছে", ok: true },
                { who: "nadia.lover", icon: <InstagramIcon className="h-4 w-4 text-[#FF4F8B]" />, text: "Maroon color ase?", status: "উত্তর গেছে", ok: true },
                { who: "Rafi Hasan", icon: <FacebookIcon className="h-4 w-4 text-[#0A7CFF]" />, text: "@Shakil dekh eta", status: "এড়ানো · ট্যাগ", ok: false },
                { who: "Mitu Akter", icon: <FacebookIcon className="h-4 w-4 text-[#0A7CFF]" />, text: "COD hobe? Sylhet", status: "উত্তর গেছে", ok: true },
                { who: "shuvo_bd", icon: <InstagramIcon className="h-4 w-4 text-[#FF4F8B]" />, text: "XL ase apu?", status: "উত্তর গেছে", ok: true },
              ].map((r) => (
                <li key={r.who} className="flex items-center gap-3 px-5 py-3.5">
                  {r.icon}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white">{r.who}</p>
                    <p className="truncate text-xs text-slate-500">{r.text}</p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium",
                      r.ok ? "bg-emerald-400/10 text-emerald-300" : "bg-white/[0.05] text-slate-400",
                    )}
                  >
                    {r.status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
