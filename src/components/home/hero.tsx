"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Menu, MessageCircle, X } from "lucide-react";
import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { cn } from "@/lib/utils";
import { gsap, MOTION_OK, useGSAP } from "./gsap";
import { GhostCta, Glow, HomeLogo, In, Out, PhoneShell, PrimaryCta, toBn, TypingBubble } from "./ui";

const LINKS = [
  { href: "#comments", label: "কমেন্ট রিপ্লাই" },
  { href: "#how", label: "কীভাবে কাজ করে" },
  { href: "#features", label: "ফিচার" },
  { href: "#pricing", label: "খরচ" },
  { href: "#faq", label: "প্রশ্ন-উত্তর" },
];

export function HomeNav({ home }: { home: string | null }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5">
      <div
        className={cn(
          "mx-auto flex h-16 max-w-6xl items-center justify-between rounded-2xl px-4 transition-all duration-500",
          scrolled ? "border border-white/10 bg-[#0b0c10]/80 shadow-[0_20px_50px_-20px_rgb(0_0_0/0.9)] backdrop-blur-xl" : "border border-transparent",
        )}
      >
        <HomeLogo />
        <nav className="hidden items-center gap-1 lg:flex">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="rounded-full px-3.5 py-2 text-sm text-slate-400 transition-colors hover:bg-white/5 hover:text-white">
              {l.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {home ? (
            <Link href={home} className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-slate-200">
              ড্যাশবোর্ড
            </Link>
          ) : (
            <>
              <Link href="/login" className="hidden rounded-full px-4 py-2.5 text-sm font-medium text-slate-300 hover:text-white sm:inline-flex">
                লগইন
              </Link>
              <Link href="/register" className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-slate-200">
                ফ্রি শুরু করুন <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          )}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 text-slate-200 lg:hidden"
            aria-label="মেনু"
            aria-expanded={open}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open ? (
        <nav className="mx-auto mt-2 flex max-w-6xl flex-col rounded-2xl border border-white/10 bg-[#0b0c10]/95 p-2 backdrop-blur-xl lg:hidden">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-xl px-4 py-3 text-[15px] text-slate-300 hover:bg-white/5 hover:text-white">
              {l.label}
            </a>
          ))}
          {!home ? (
            <Link href="/login" className="rounded-xl px-4 py-3 text-[15px] text-slate-300 hover:bg-white/5 hover:text-white">
              লগইন
            </Link>
          ) : null}
        </nav>
      ) : null}
    </header>
  );
}

const PAGE = "RG";

export function Hero({ freeCredits, home }: { freeCredits: number; home: string | null }) {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        // Entrance
        gsap
          .timeline({ defaults: { ease: "expo.out" } })
          .fromTo("[data-h-word]", { yPercent: 120 }, { yPercent: 0, duration: 1.3, stagger: 0.07 }, 0.15)
          .fromTo("[data-h-fade]", { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 1.1, stagger: 0.09 }, 0.4)
          .fromTo("[data-h-phone]", { autoAlpha: 0, y: 120, rotateX: 22, scale: 0.9 }, { autoAlpha: 1, y: 0, rotateX: 0, scale: 1, duration: 1.8 }, 0.3)
          .fromTo("[data-h-chip]", { autoAlpha: 0, scale: 0.7, y: 24 }, { autoAlpha: 1, scale: 1, y: 0, duration: 1, stagger: 0.14, ease: "back.out(1.7)" }, 1.1);

        gsap.to("[data-h-chip]", { y: "+=12", duration: 3, ease: "sine.inOut", yoyo: true, repeat: -1, stagger: { each: 0.6, from: "random" }, delay: 2.4 });
        gsap.to("[data-h-orb='a']", { xPercent: 20, yPercent: 14, scale: 1.15, duration: 10, ease: "sine.inOut", yoyo: true, repeat: -1 });
        gsap.to("[data-h-orb='b']", { xPercent: -16, yPercent: -12, duration: 12, ease: "sine.inOut", yoyo: true, repeat: -1 });

        // The Messenger conversation, on a loop
        const scope = root.current!;
        const viewport = scope.querySelector<HTMLElement>("[data-chat-viewport]");
        const track = scope.querySelector<HTMLElement>("[data-chat-track]");
        const typing = scope.querySelector<HTMLElement>("[data-chat-typing]");
        const items = gsap.utils.toArray<HTMLElement>("[data-chat]", scope);
        if (viewport && track && typing && items.length) {
          const offset = (el: HTMLElement, room: number) => Math.min(0, viewport.clientHeight - (el.offsetTop + el.offsetHeight) - room);
          gsap.set(items, { autoAlpha: 0, y: 16, scale: 0.96, transformOrigin: "bottom center" });
          gsap.set(typing, { autoAlpha: 0 });
          const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.4, delay: 1.6 });
          items.forEach((el) => {
            const ai = el.dataset.chat === "ai";
            if (ai) {
              tl.to(track, { y: () => offset(items[Math.max(0, items.indexOf(el) - 1)], 64), duration: 0.4, ease: "power2.out" })
                .to(typing, { autoAlpha: 1, duration: 0.2 }, "<")
                .to({}, { duration: 1.2 })
                .to(typing, { autoAlpha: 0, duration: 0.15 });
            }
            tl.to(el, { autoAlpha: 1, y: 0, scale: 1, duration: 0.5, ease: "back.out(1.6)" }).to(
              track,
              { y: () => offset(el, 14), duration: 0.6, ease: "power2.inOut" },
              "<",
            );
            tl.to({}, { duration: ai ? 1.6 : 0.8 });
          });
          tl.to({}, { duration: 2.6 }).to(items, { autoAlpha: 0, duration: 0.5 }).set(track, { y: 0 }).set(items, { y: 16, scale: 0.96 });
        }

        // Mouse parallax
        if (window.matchMedia("(pointer: fine)").matches) {
          const layers = gsap.utils.toArray<HTMLElement>("[data-depth]", scope).map((el) => ({
            d: Number(el.dataset.depth),
            x: gsap.quickTo(el, "x", { duration: 1, ease: "power3" }),
            y: gsap.quickTo(el, "y", { duration: 1, ease: "power3" }),
          }));
          const move = (e: PointerEvent) => {
            const nx = e.clientX / window.innerWidth - 0.5;
            const ny = e.clientY / window.innerHeight - 0.5;
            layers.forEach((l) => (l.x(nx * l.d), l.y(ny * l.d)));
          };
          window.addEventListener("pointermove", move);
          return () => window.removeEventListener("pointermove", move);
        }
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  const line1 = "আপনার পেজের সেলসম্যান,".split(" ");
  const line2 = "যে কখনো ঘুমায় না".split(" ");

  return (
    <section ref={root} className="relative overflow-hidden pb-16 pt-32 sm:pt-36">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="hm-grid absolute inset-0 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_25%,#000_30%,transparent_100%)]" />
        <Glow className="-left-40 -top-32 h-[560px] w-[560px] bg-[#0A7CFF]/30" />
        <div data-h-orb="a" className="absolute right-[-10%] top-0 h-[520px] w-[520px] rounded-full bg-[#7B3CFF]/25 blur-[140px]" />
        <div data-h-orb="b" className="absolute bottom-0 left-1/3 h-[360px] w-[600px] rounded-full bg-[#FF4F8B]/10 blur-[130px]" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[#050608]" />
      </div>

      <div className="container relative grid items-center gap-16 lg:grid-cols-[1.1fr_1fr] lg:gap-8">
        {/* Copy */}
        <div>
          <a
            data-h-fade
            href="#comments"
            className="group inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3.5 text-[13px] text-slate-300 backdrop-blur transition-colors hover:border-white/20 hover:text-white"
          >
            <span className="hm-grad-bg rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white">নতুন</span>
            পোস্টের কমেন্টেও এখন নাম ধরে উত্তর
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </a>

          <h1 className="mt-7 font-display text-[2.6rem] font-extrabold leading-[1.12] tracking-tight text-white sm:text-6xl lg:text-[4.1rem]">
            <span className="block">
              {line1.map((w, i) => (
                <span key={i} className="hm-mask mr-[0.22em]">
                  <span data-h-word className="inline-block">
                    {w}
                  </span>
                </span>
              ))}
            </span>
            <span className="block">
              {line2.map((w, i) => (
                <span key={i} className="hm-mask mr-[0.22em]">
                  <span data-h-word className="hm-grad inline-block">
                    {w}
                  </span>
                </span>
              ))}
            </span>
          </h1>

          <p data-h-fade className="mt-6 max-w-xl text-pretty text-base leading-relaxed text-slate-400 sm:text-lg">
            Messenger আর Instagram-এর ইনবক্সে বাংলা, Banglish বা English-এ উত্তর দেয়। ক্যাটালগ থেকে দাম-স্টক বলে, ডেলিভারি চার্জ হিসাব করে, নাম-ফোন-ঠিকানা
            নিয়ে অর্ডার কনফার্ম করে। পোস্টে কেউ “দাম কত?” লিখলে কমেন্টে নাম ধরে উত্তর দিয়ে বাকিটা পাঠায় ইনবক্সে।
          </p>

          <ul data-h-fade className="mt-6 flex flex-wrap gap-x-5 gap-y-2.5 text-sm text-slate-300">
            {["মাসিক চার্জ নেই", `${toBn(freeCredits)} ফ্রি ক্রেডিট`, "কোডিং লাগে না", "কোনো চুক্তি নেই"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400/15">
                  <Check className="h-3 w-3 text-emerald-300" />
                </span>
                {t}
              </li>
            ))}
          </ul>

          <div data-h-fade className="mt-9 flex flex-wrap items-center gap-3">
            <PrimaryCta href={home ?? "/register"}>{home ? "ড্যাশবোর্ড খুলুন" : "ফ্রি শুরু করুন"}</PrimaryCta>
            <GhostCta href="#how">কীভাবে অর্ডার নেয় দেখুন</GhostCta>
          </div>

          <div data-h-fade className="mt-10 flex flex-wrap items-center gap-6 text-sm text-slate-400">
            <span className="flex items-center gap-2">
              <FacebookIcon className="h-4 w-4 text-[#0A7CFF]" /> Messenger
            </span>
            <span className="flex items-center gap-2">
              <InstagramIcon className="h-4 w-4 text-[#FF4F8B]" /> Instagram
            </span>
            <span className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-[#8B5CFF]" /> পোস্টের কমেন্ট
            </span>
          </div>
        </div>

        {/* Phone */}
        <div className="relative mx-auto flex h-[700px] w-full max-w-[600px] items-center justify-center [perspective:1600px]">
          <div aria-hidden className="absolute h-[460px] w-[460px] rounded-full border border-white/[0.06]" />
          <div aria-hidden className="absolute h-[620px] w-[620px] animate-spin-slow rounded-full border border-dashed border-white/[0.06]" />
          <div aria-hidden className="absolute h-[360px] w-[360px] rounded-full bg-[#0A7CFF]/25 blur-[90px]" />

          <div data-depth="12" className="relative">
            <div data-h-phone>
              <PhoneShell name="Gadget Hub" initials={PAGE}>
                <div data-chat-viewport className="absolute inset-0 overflow-hidden px-3">
                  <div data-chat-track className="space-y-2 pt-3">
                    <p className="pb-1 text-center text-[11px] font-medium text-black/40">11:42 PM</p>
                    <Out data-chat="me">vai neckband ta koto? stock e ase?</Out>
                    <In data-chat="ai" initials={PAGE}>
                      {"জি ভাইয়া, আছে! 🎧\nWireless Neckband Pro ৳১,৮৫০\n৬ মাস ওয়ারেন্টি, স্টকে আছে ১২টা।"}
                    </In>
                    <Out data-chat="me">Mirpur e delivery charge koto?</Out>
                    <In data-chat="ai" initials={PAGE}>
                      {"ঢাকার ভিতরে ডেলিভারি ৳৬০, ক্যাশ অন ডেলিভারি ✅\nঅর্ডার করতে নাম, ফোন আর ঠিকানা দিন।"}
                    </In>
                    <Out data-chat="me">Tanvir Ahmed, 01812345678, House 7, Road 3, Mirpur 10</Out>
                    <In data-chat="ai" initials={PAGE}>
                      {"✅ অর্ডার #১০৪২ কনফার্ম!\nNeckband Pro × ১ · ৳১,৮৫০\nডেলিভারি · ৳৬০\nমোট ৳১,৯১০ (ক্যাশ অন ডেলিভারি)"}
                    </In>
                  </div>
                  <div data-chat-typing="" className="absolute bottom-3 left-3">
                    <TypingBubble initials={PAGE} />
                  </div>
                </div>
              </PhoneShell>
            </div>
          </div>

          {/* Floating cards */}
          <div data-depth="36" className="absolute left-0 top-[40px] max-sm:hidden lg:-left-20 lg:top-[70px]">
            <div data-h-chip className="hm-card w-[200px] rounded-2xl p-3 backdrop-blur-xl">
              <p className="flex items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-wider text-slate-500">
                <MessageCircle className="h-3 w-3 text-[#8B5CFF]" /> নতুন কমেন্ট
              </p>
              <p className="mt-1.5 text-[12.5px] text-slate-300">
                <b className="text-white">Sadia:</b> apu dam koto?
              </p>
              <p className="mt-1.5 rounded-lg bg-white/[0.06] px-2 py-1.5 text-[12px] text-slate-200">
                <span className="hm-grad font-semibold">Sadia আপু,</span> ইনবক্সে সব জানিয়েছি ✅
              </p>
            </div>
          </div>
          <div data-depth="48" className="absolute right-0 top-[220px] max-sm:hidden lg:-right-14">
            <div data-h-chip className="hm-card flex items-center gap-2.5 rounded-2xl px-3.5 py-3 backdrop-blur-xl">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300">
                <Check className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[12.5px] font-semibold text-white">অর্ডার #১০৪২</p>
                <p className="text-[11px] text-slate-400">৳১,৯১০ · ক্যাশ অন ডেলিভারি</p>
              </div>
            </div>
          </div>
          <div data-depth="28" className="absolute left-0 bottom-[150px] max-sm:hidden lg:-left-16">
            <div data-h-chip className="hm-card flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-[12px] backdrop-blur-xl">
              <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10.5px] text-slate-300">Banglish</span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
              <span className="rounded-md bg-[#0A7CFF]/20 px-1.5 py-0.5 text-[11px] text-[#8cc4ff]">বাংলা উত্তর</span>
            </div>
          </div>
          <div data-depth="40" className="absolute right-0 bottom-[60px] max-sm:hidden lg:-right-14">
            <div data-h-chip className="hm-card flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-[12px] text-slate-300 backdrop-blur-xl">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              রাত ৩টাতেও অটো রিপ্লাই
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
