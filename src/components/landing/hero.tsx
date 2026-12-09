"use client";

import Link from "next/link";
import { useRef } from "react";
import { ArrowRight, Check, Globe, PlayCircle } from "lucide-react";
import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { Button } from "@/components/ui/button";
import { gsap, MOTION_OK, useGSAP } from "./gsap";
import { Bubble, OrderCard, PhoneFrame, ProductCard, toBn, TypingDots } from "./primitives";

const HEADLINE_1 = "গ্রাহক মেসেজ করবে,";
const HEADLINE_2 = "অর্ডার নেবে AI";

export function Hero({ freeCredits, home }: { freeCredits: number; home: string | null }) {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      (window as unknown as { __ocHero?: boolean }).__ocHero = true;
      const mm = gsap.matchMedia();

      mm.add(MOTION_OK, () => {
        // ---- Entrance -------------------------------------------------------
        const intro = gsap.timeline({ defaults: { ease: "expo.out" } });
        intro
          .fromTo("[data-hero-word]", { autoAlpha: 0, yPercent: 110 }, { autoAlpha: 1, yPercent: 0, duration: 1.2, stagger: 0.07 }, 0.1)
          .fromTo("[data-hero-fade]", { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 1, stagger: 0.08 }, 0.35)
          .fromTo("[data-hero-phone]", { autoAlpha: 0, y: 80, rotateX: 18, rotateY: -14, scale: 0.92 }, { autoAlpha: 1, y: 0, rotateX: 0, rotateY: -8, scale: 1, duration: 1.6 }, 0.25)
          .fromTo("[data-hero-chip]", { autoAlpha: 0, scale: 0.6, y: 20 }, { autoAlpha: 1, scale: 1, y: 0, duration: 0.9, stagger: 0.12, ease: "back.out(1.8)" }, 0.9);

        // ---- Ambient aurora ---------------------------------------------------
        gsap.to("[data-aurora='a']", { xPercent: 18, yPercent: 12, scale: 1.15, duration: 9, ease: "sine.inOut", yoyo: true, repeat: -1 });
        gsap.to("[data-aurora='b']", { xPercent: -14, yPercent: -10, scale: 0.9, duration: 11, ease: "sine.inOut", yoyo: true, repeat: -1 });
        gsap.to("[data-aurora='c']", { xPercent: 10, yPercent: -16, duration: 13, ease: "sine.inOut", yoyo: true, repeat: -1 });
        gsap.to("[data-hero-chip]", { y: "+=10", duration: 2.6, ease: "sine.inOut", yoyo: true, repeat: -1, stagger: { each: 0.5, from: "random" }, delay: 2 });

        // ---- Looping conversation inside the phone ----------------------------
        const viewport = root.current?.querySelector<HTMLElement>("[data-chat-viewport]");
        const track = root.current?.querySelector<HTMLElement>("[data-chat-track]");
        const items = gsap.utils.toArray<HTMLElement>("[data-chat]", root.current);
        const typing = root.current?.querySelector<HTMLElement>("[data-chat-typing]");
        if (viewport && track && typing && items.length) {
          const scrollTo = (el: HTMLElement) => Math.min(0, viewport.clientHeight - (el.offsetTop + el.offsetHeight) - 14);
          gsap.set(items, { autoAlpha: 0, y: 14 });
          gsap.set(typing, { autoAlpha: 0 });
          const chat = gsap.timeline({ repeat: -1, repeatDelay: 0.6, delay: 1.4 });
          items.forEach((el) => {
            const isAi = el.dataset.chat === "ai";
            if (isAi) {
              chat.to(typing, { autoAlpha: 1, duration: 0.2 }).to({}, { duration: 1.1 }).to(typing, { autoAlpha: 0, duration: 0.15 });
            }
            chat
              .to(el, { autoAlpha: 1, y: 0, duration: 0.5, ease: "power3.out" })
              .to(track, { y: () => scrollTo(el), duration: 0.6, ease: "power2.inOut" }, "<")
              .to({}, { duration: isAi ? 1.4 : 0.9 });
          });
          chat
            .to({}, { duration: 2.4 })
            .to(items, { autoAlpha: 0, duration: 0.4 })
            .set(track, { y: 0 })
            .set(items, { y: 14 });
        }

        // ---- Mouse parallax (pointer devices only) ---------------------------
        if (window.matchMedia("(pointer: fine)").matches && root.current) {
          const layers = gsap.utils.toArray<HTMLElement>("[data-depth]", root.current).map((el) => ({
            depth: Number(el.dataset.depth),
            x: gsap.quickTo(el, "x", { duration: 0.9, ease: "power3" }),
            y: gsap.quickTo(el, "y", { duration: 0.9, ease: "power3" }),
          }));
          const onMove = (e: PointerEvent) => {
            const nx = e.clientX / window.innerWidth - 0.5;
            const ny = e.clientY / window.innerHeight - 0.5;
            layers.forEach((l) => {
              l.x(nx * l.depth);
              l.y(ny * l.depth);
            });
          };
          window.addEventListener("pointermove", onMove);
          return () => window.removeEventListener("pointermove", onMove);
        }
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} className="relative overflow-hidden pb-10 pt-32 sm:pt-36 lg:pb-16">
      {/* Background */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="landing-grid absolute inset-0 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_30%,#000_40%,transparent_100%)]" />
        <div data-aurora="a" className="absolute -left-40 -top-40 h-[560px] w-[560px] rounded-full bg-brand-600/35 blur-[130px]" />
        <div data-aurora="b" className="absolute -right-32 top-10 h-[520px] w-[520px] rounded-full bg-fuchsia-600/25 blur-[140px]" />
        <div data-aurora="c" className="absolute bottom-0 left-1/3 h-[380px] w-[620px] rounded-full bg-sky-500/15 blur-[130px]" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[hsl(var(--ink))]" />
      </div>

      <div className="container relative grid items-center gap-16 lg:grid-cols-[1.08fr_1fr] lg:gap-10">
        {/* Copy */}
        <div>
          <a
            data-hero-fade
            href="#how"
            className="group inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3 text-[13px] text-slate-300 backdrop-blur transition-colors hover:border-brand-400/40 hover:text-white"
          >
            <span className="rounded-full bg-gradient-to-r from-brand-500 to-fuchsia-500 px-2.5 py-0.5 text-[11px] font-semibold text-white">নতুন</span>
            Messenger, Instagram আর ওয়েবসাইট — এক ইনবক্সে
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </a>

          <h1 className="mt-7 font-display text-[2.7rem] font-extrabold leading-[1.08] tracking-tight text-white sm:text-6xl lg:text-[4.4rem]">
            <span className="block">
              {HEADLINE_1.split(" ").map((w, i) => (
                <span key={i} className="reveal-mask mr-[0.22em]">
                  <span data-hero-word className="inline-block">
                    {w}
                  </span>
                </span>
              ))}
            </span>
            <span className="block">
              {HEADLINE_2.split(" ").map((w, i) => (
                <span key={i} className="reveal-mask mr-[0.22em]">
                  <span data-hero-word className="text-gradient inline-block">
                    {w}
                  </span>
                </span>
              ))}
            </span>
          </h1>

          <p data-hero-fade className="mt-6 max-w-xl text-pretty text-base leading-relaxed text-slate-400 sm:text-lg">
            OmniChat AI আপনার Facebook পেজ, Instagram আর ওয়েবসাইটের চ্যাটে বাংলা, Banglish বা English-এ উত্তর দেয় — ক্যাটালগ থেকে দাম-স্টক বলে, ডেলিভারি
            চার্জ হিসাব করে, নাম-ফোন-ঠিকানা নিয়ে অর্ডার কনফার্ম করে — মাঝরাতেও, ছুটির দিনেও।
          </p>

          <ul data-hero-fade className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-300">
            {["মাসিক চার্জ শূন্য", `${toBn(freeCredits)} ফ্রি ক্রেডিট`, "কোডিং ছাড়াই সেটআপ", "কোনো চুক্তি নেই"].map((t) => (
              <li key={t} className="flex items-center gap-1.5">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-400/15">
                  <Check className="h-3 w-3 text-emerald-300" />
                </span>
                {t}
              </li>
            ))}
          </ul>

          <div data-hero-fade className="mt-9 flex flex-wrap items-center gap-3">
            <Button
              asChild
              size="lg"
              className="group h-12 rounded-xl bg-gradient-to-r from-brand-500 to-violet-600 px-6 text-base shadow-[0_10px_40px_-8px_rgb(99_102_241/0.8)] transition-shadow hover:shadow-[0_14px_50px_-6px_rgb(139_92_246/0.9)]"
            >
              <Link href={home ?? "/register"}>
                {home ? "ড্যাশবোর্ড খুলুন" : "ফ্রি শুরু করুন"}
                <ArrowRight className="transition-transform group-hover:translate-x-1" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="ghost" className="h-12 rounded-xl border border-white/10 bg-white/[0.03] px-5 text-base text-slate-200 hover:bg-white/[0.07] hover:text-white">
              <a href="#how">
                <PlayCircle /> একটা অর্ডার দেখুন
              </a>
            </Button>
          </div>

          <div data-hero-fade className="mt-10">
            <p className="text-xs text-slate-500">গ্রাহক যেখানে, OmniChat সেখানে</p>
            <div className="mt-3 flex flex-wrap items-center gap-5 text-sm text-slate-400">
              <span className="flex items-center gap-2">
                <FacebookIcon className="h-4 w-4 text-[#1877F2]" /> Messenger
              </span>
              <span className="flex items-center gap-2">
                <InstagramIcon className="h-4 w-4 text-pink-400" /> Instagram
              </span>
              <span className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-brand-300" /> ওয়েবসাইট চ্যাট
              </span>
            </div>
          </div>
        </div>

        {/* Phone stage */}
        <div className="relative mx-auto flex h-[640px] w-full max-w-[600px] items-center justify-center [perspective:1400px]">
          <div aria-hidden className="absolute h-[420px] w-[420px] rounded-full border border-white/[0.06]" />
          <div aria-hidden className="absolute h-[560px] w-[560px] animate-spin-slow rounded-full border border-dashed border-white/[0.06]" />

          <div data-depth="14" className="relative">
            <div data-hero-phone className="[transform-style:preserve-3d]" style={{ transform: "rotateY(-8deg)" }}>
              <PhoneFrame>
                <div data-chat-viewport className="absolute inset-0 overflow-hidden px-3 pt-3">
                  <div data-chat-track className="space-y-2.5">
                    <p className="text-center text-[10px] text-slate-500">আজ রাত ৩:১২</p>
                    <Bubble from="customer" data-chat="customer">
                      Neckband ta koto? Stock e ase?
                    </Bubble>
                    <div data-chat="ai" className="space-y-2">
                      <Bubble from="ai">জি আছে! Wireless Neckband Pro — ৳১,৮৫০, স্টকে ১২টা আছে 🎧</Bubble>
                      <div className="flex gap-2 pl-1">
                        <ProductCard name="Wireless Neckband Pro" price="৳১,৮৫০" stock="স্টকে আছে" />
                      </div>
                    </div>
                    <Bubble from="customer" data-chat="customer">
                      Mirpur e delivery charge koto?
                    </Bubble>
                    <Bubble from="ai" data-chat="ai">
                      ঢাকার ভিতরে ডেলিভারি চার্জ ৳৬০। অর্ডার করতে নাম, ফোন নম্বর আর ঠিকানা দিন 😊
                    </Bubble>
                    <Bubble from="customer" data-chat="customer">
                      Tanvir Ahmed, 01812-345678, House 7, Road 3, Mirpur 10
                    </Bubble>
                    <div data-chat="ai">
                      <OrderCard
                        number="#১০৪২"
                        lines={[
                          { label: "Wireless Neckband Pro × ১", amount: "৳১,৮৫০" },
                          { label: "ডেলিভারি (ঢাকার ভিতরে)", amount: "৳৬০" },
                        ]}
                        total="৳১,৯১০"
                      />
                    </div>
                  </div>
                  <TypingDots data-chat-typing="" className="absolute bottom-3 left-3" />
                </div>
              </PhoneFrame>
            </div>
          </div>

          {/* Floating chips */}
          <div data-depth="34" className="absolute max-sm:hidden -left-1 bottom-[150px] sm:-left-2">
            <div data-hero-chip className="glass flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300">✓</span>
              <div>
                <p className="text-[12px] font-semibold text-white">অর্ডার #১০৪২ কনফার্ম</p>
                <p className="text-[11px] text-slate-400">৳১,৯১০ · ক্যাশ অন ডেলিভারি</p>
              </div>
            </div>
          </div>
          <div data-depth="48" className="absolute max-sm:hidden -right-1 top-[110px] sm:-right-3">
            <div data-hero-chip className="glass rounded-2xl px-3.5 py-2.5">
              <p className="text-[10px] uppercase tracking-widest text-slate-500">ডেলিভারি চার্জ</p>
              <p className="mt-0.5 text-[12.5px] font-semibold text-white">
                ঢাকার ভিতরে <span className="text-brand-300">৳৬০</span> · বাইরে <span className="text-brand-300">৳১২০</span>
              </p>
            </div>
          </div>
          <div data-depth="26" className="absolute max-sm:hidden -left-1 top-[170px] sm:-left-4">
            <div data-hero-chip className="glass flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-[12px]">
              <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10.5px] text-slate-300">Banglish</span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
              <span className="rounded-md bg-brand-500/20 px-1.5 py-0.5 text-[11px] text-brand-200">বাংলা উত্তর</span>
            </div>
          </div>
          <div data-depth="40" className="absolute max-sm:hidden -right-1 bottom-[70px] sm:-right-4">
            <div data-hero-chip className="glass flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-[12px] text-slate-300">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-fuchsia-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-fuchsia-400" />
              </span>
              ১ উত্তর = ১ ক্রেডিট
            </div>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="container relative mt-16 lg:mt-8">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-white/[0.07] bg-white/[0.07] lg:grid-cols-4">
          {[
            { value: "২৪/৭", label: "আপনি ঘুমালেও চ্যাটের উত্তর যায়" },
            { counter: 3, suffix: "টা চ্যানেল", label: "Messenger, Instagram, ওয়েবসাইট — এক ইনবক্স" },
            { counter: 0, prefix: "৳", label: "সাবস্ক্রিপশন — খরচ শুধু পাঠানো উত্তরে" },
            { counter: freeCredits, label: "ফ্রি ক্রেডিট দিয়ে শুরু, কার্ড লাগবে না" },
          ].map((s, i) => (
            <div key={i} data-reveal className="bg-[#08091a] p-6 sm:p-8">
              <p className="font-bn-num text-[1.75rem] font-bold leading-tight tracking-tight text-white sm:text-5xl">
                {"counter" in s ? (
                  <span data-counter={s.counter} data-bn="" data-prefix={s.prefix ?? ""} data-suffix={s.suffix ?? ""}>
                    {`${s.prefix ?? ""}${toBn(s.counter ?? 0)}${s.suffix ?? ""}`}
                  </span>
                ) : (
                  s.value
                )}
              </p>
              <p className="mt-2 text-sm text-slate-400">{s.label}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
