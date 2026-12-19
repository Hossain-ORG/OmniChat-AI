"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Check, Clock3, Headphones, MessageCircle, Menu, ShoppingBag, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { HomeUserMenu, type HomeViewer } from "./user-menu";
import { gsap, MOTION_OK, useGSAP } from "./gsap";
import { LangSwitch as HomeLangSwitch } from "@/components/shared/lang-switch";
import { GhostCta, Glow, HomeLogo, In, Out, PhoneShell, PrimaryCta, ProductCards, num, tr, type Lang, TypingBubble } from "./ui";

const navLinks = (lang: Lang) => [
  { href: "#how", label: tr(lang, "How it works", "কীভাবে কাজ করে") },
  { href: "#features", label: tr(lang, "Features", "ফিচার") },
  { href: "#pricing", label: tr(lang, "Pricing", "খরচ") },
  { href: "#faq", label: tr(lang, "FAQ", "প্রশ্ন-উত্তর") },
];

export function HomeNav({ viewer, lang }: { viewer: HomeViewer | null; lang: Lang }) {
  const LINKS = useMemo(() => navLinks(lang), [lang]);
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 16);
      // Highlight the menu item whose section is under the header.
      const line = 140;
      let found: string | null = null;
      for (const l of LINKS) {
        const el = document.querySelector<HTMLElement>(l.href);
        if (el && el.getBoundingClientRect().top <= line && el.getBoundingClientRect().bottom > line) found = l.href;
      }
      setCurrent(found);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [LINKS]);

  // Smooth-scroll every in-page "#section" link on the landing page, leaving room for the fixed header.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href^="#"], a[href="/"]');
      const hash = a?.getAttribute("href");
      if (!hash || hash === "#") return;
      if (hash === "/") {
        // Logo (or any home link) on the landing page: glide back to the top instead of reloading.
        e.preventDefault();
        setOpen(false);
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
        history.replaceState(null, "", "/");
        return;
      }
      const target = document.querySelector<HTMLElement>(hash);
      if (!target) return;
      e.preventDefault();
      setOpen(false);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const top = target.getBoundingClientRect().top + window.scrollY - 96;
      window.scrollTo({ top, behavior: reduce ? "auto" : "smooth" });
      history.replaceState(null, "", hash);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5">
      <div
        className={cn(
          "relative mx-auto grid h-16 max-w-[79rem] grid-cols-[1fr_auto] items-center gap-4 rounded-2xl px-4 transition-all duration-500 lg:grid-cols-[1fr_auto_1fr]",
          scrolled
            ? "border border-white/10 bg-[#0b0c10]/75 shadow-[0_20px_50px_-20px_rgb(0_0_0/0.9)] backdrop-blur-xl"
            : "border border-white/[0.04] bg-white/[0.02] backdrop-blur-md",
        )}
      >
        {/* Brand-gradient hairline under the bar */}
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-8 -bottom-px h-px bg-gradient-to-r from-transparent via-[#1f5bff]/70 to-transparent transition-opacity duration-500",
            scrolled ? "opacity-100" : "opacity-0",
          )}
        />
        <HomeLogo lang={lang} />
        <nav className="hidden items-center gap-0.5 rounded-full border border-white/[0.06] bg-white/[0.03] p-1 lg:flex">
          {LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              aria-current={current === l.href ? "true" : undefined}
              className={cn(
                "whitespace-nowrap rounded-full px-4 py-1.5 text-sm transition-colors",
                current === l.href ? "bg-white/[0.1] text-white" : "text-slate-400 hover:bg-white/[0.07] hover:text-white",
              )}
            >
              {l.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center justify-end gap-2">
          <HomeLangSwitch lang={lang} className="hidden sm:flex" />
          {viewer ? (
            <HomeUserMenu viewer={viewer} lang={lang} />
          ) : (
            <>
              <Link href="/login" className="hidden rounded-full px-4 py-2.5 text-sm font-medium text-slate-300 hover:text-white sm:inline-flex">
                {tr(lang, "Log in", "লগইন")}
              </Link>
              <Link href="/register" className="hm-grad-bg inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgb(31_91_255/0.9)] transition hover:brightness-110">
                {tr(lang, "Start free", "ফ্রি শুরু করুন")} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          )}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 text-slate-200 lg:hidden"
            aria-label={tr(lang, "Menu", "মেনু")}
            aria-expanded={open}
          >
            <span className="relative h-5 w-5">
              <Menu className={cn("absolute inset-0 h-5 w-5 transition-all duration-300", open ? "rotate-90 scale-50 opacity-0" : "rotate-0 scale-100 opacity-100")} />
              <X className={cn("absolute inset-0 h-5 w-5 transition-all duration-300", open ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-50 opacity-0")} />
            </span>
          </button>
        </div>
      </div>
      {/* Mobile menu: always mounted so it can animate open and closed (height via grid rows, plus fade/slide). */}
      <div
        className={cn(
          "mx-auto grid max-w-[79rem] transition-[grid-template-rows,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none lg:hidden",
          open ? "mt-2 grid-rows-[1fr]" : "mt-0 grid-rows-[0fr]",
        )}
        aria-hidden={!open}
        inert={!open}
      >
        <div className="min-h-0 overflow-hidden">
          <nav
            className={cn(
              "flex origin-top flex-col rounded-2xl border border-white/10 bg-[#0b0c10]/95 p-2 backdrop-blur-xl transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              open ? "translate-y-0 scale-100 opacity-100" : "-translate-y-2 scale-[0.98] opacity-0",
            )}
          >
            {[...LINKS, ...(!viewer ? [{ href: "/login", label: tr(lang, "Log in", "লগইন") }] : [])].map((l, i) => {
              const cls = cn(
                "rounded-xl px-4 py-3 text-[15px] transition-[opacity,transform,background-color,color] duration-300 ease-out motion-reduce:transition-none",
                current === l.href ? "bg-white/[0.08] text-white" : "text-slate-300 hover:bg-white/5 hover:text-white",
                open ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0",
              );
              const style = { transitionDelay: open ? `${60 + i * 40}ms` : "0ms" };
              return l.href.startsWith("#") ? (
                <a key={l.href} href={l.href} className={cls} style={style}>
                  {l.label}
                </a>
              ) : (
                <Link key={l.href} href={l.href} className={cls} style={style}>
                  {l.label}
                </Link>
              );
            })}
            <div className="flex items-center justify-between px-4 py-3 sm:hidden">
              <span className="text-[15px] text-slate-300">{tr(lang, "Language", "ভাষা")}</span>
              <HomeLangSwitch lang={lang} />
            </div>
          </nav>
        </div>
      </div>
    </header>
  );
}

const PAGE = "RG";

export function Hero({ freeCredits, home, lang }: { freeCredits: number; home: string | null; lang: Lang }) {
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
          .fromTo("[data-h-phone]", { autoAlpha: 0, y: 120, rotateX: 22, scale: 0.9 }, { autoAlpha: 1, y: 0, rotateX: 0, scale: 1, duration: 1.8 }, 0.3);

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
          const tapBtn = scope.querySelector<HTMLElement>("[data-chat-tap]");
          const ripple = scope.querySelector<HTMLElement>("[data-chat-ripple]");
          items.forEach((el) => {
            const ai = el.dataset.chat === "ai";
            if (el.dataset.tapped !== undefined && tapBtn && ripple) {
              // Customer taps the card's "এটি নিতে চাই" button; Messenger then posts it as their message.
              tl.fromTo(ripple, { scale: 0, autoAlpha: 1 }, { scale: 1.6, autoAlpha: 0, duration: 0.6, ease: "power2.out" })
                .to(tapBtn, { backgroundColor: "rgba(10,124,255,0.12)", duration: 0.12 }, "<")
                .to(tapBtn, { backgroundColor: "rgba(10,124,255,0)", duration: 0.4 }, "<0.2");
            }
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
    // Re-run when the language changes so the chat loop animates the new bubbles.
    { scope: root, dependencies: [lang], revertOnUpdate: true },
  );

  const line1 = tr(lang, "You grow sales,", "আপনি সেল বাড়ান,").split(" ");
  const line2 = tr(lang, "AI handles the inbox", "ইনবক্স সামলাবে AI").split(" ");

  return (
    <section ref={root} className="relative overflow-hidden pb-16 pt-32 sm:pt-36">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="hm-grid absolute inset-0 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_25%,#000_30%,transparent_100%)]" />
        <Glow className="-left-40 -top-32 h-[560px] w-[560px] bg-[#0A7CFF]/30" />
        <div data-h-orb="a" className="absolute right-[-10%] top-0 h-[520px] w-[520px] rounded-full bg-[#7B3CFF]/25 blur-[140px]" />
        <div data-h-orb="b" className="absolute bottom-0 left-1/3 h-[360px] w-[600px] rounded-full bg-[#FF4F8B]/10 blur-[130px]" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[#050608]" />
      </div>

      <div className="container relative grid items-center gap-14 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-16 xl:gap-24">
        {/* Copy */}
        <div>
          <a
            data-h-fade
            href="#how"
            className="group inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3.5 text-[13px] text-slate-300 backdrop-blur transition-colors hover:border-white/20 hover:text-white"
          >
            <span className="hm-grad-bg inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white">
              <Sparkles className="h-3 w-3" /> Aialap
            </span>
            <span className="font-medium text-white">Auto Reply.</span>
            <span className="hm-grad font-semibold">More Sales.</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </a>

          <h1 className="mt-7 font-display text-[2.5rem] font-extrabold leading-[1.2] tracking-tight text-white sm:text-6xl lg:text-[4rem]">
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
            {lang === "en" ? (
              <>
                Whatever customers ask on Messenger, Instagram or your website chat, Aialap <Hl>replies instantly</Hl>. It quotes{" "}
                <Hl>price and stock</Hl> from your catalog, works out the delivery charge, then <Hl>confirms the order in the chat</Hl>. It even{" "}
                <Hl>replies to post comments by name</Hl>.
              </>
            ) : (
              <>
                Messenger, Instagram আর ওয়েবসাইটের চ্যাটে কাস্টমার যা-ই জিজ্ঞেস করুক, Aialap <Hl>সাথে সাথে উত্তর</Hl> দেয়। আপনার ক্যাটালগ থেকে{" "}
                <Hl>দাম আর স্টক</Hl> বলে, ডেলিভারি চার্জ হিসাব করে, তারপর <Hl>চ্যাটেই অর্ডার কনফার্ম</Hl> করে। পোস্টের <Hl>কমেন্টেও নাম ধরে রিপ্লাই</Hl> দেয়।
              </>
            )}
          </p>

          {/* Highlights */}
          <div data-h-fade className="mt-7 grid max-w-xl grid-cols-1 gap-2.5 sm:grid-cols-3">
            {[
              { icon: Clock3, title: tr(lang, "Always on, 24/7", "২৪/৭ চালু"), sub: tr(lang, "Replies even at 3 AM", "রাত ৩টাতেও উত্তর") },
              { icon: MessageCircle, title: tr(lang, "Comment replies", "কমেন্ট রিপ্লাই"), sub: tr(lang, "Answers posts by name", "পোস্টে নাম ধরে উত্তর") },
              { icon: ShoppingBag, title: tr(lang, "Auto orders", "অটো অর্ডার"), sub: tr(lang, "Booked from the chat", "চ্যাট থেকেই বুকিং") },
            ].map(({ icon: Icon, title, sub }) => (
              <div key={title} className="hm-card flex items-center gap-3 rounded-2xl px-3.5 py-3">
                <span className="hm-grad-bg flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-[0_6px_18px_-6px_rgb(31_91_255/0.9)]">
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold text-white">{title}</span>
                  <span className="block truncate text-[11.5px] text-slate-400">{sub}</span>
                </span>
              </div>
            ))}
          </div>

          <ul data-h-fade className="mt-6 flex flex-wrap gap-x-5 gap-y-2.5 text-sm text-slate-300">
            {(lang === "en"
              ? ["No monthly fee", `${num(lang, freeCredits)} free credits`, "No coding", "No contract"]
              : ["মাসিক চার্জ নেই", `${num(lang, freeCredits)} ফ্রি ক্রেডিট`, "কোডিং লাগে না", "কোনো চুক্তি নেই"]
            ).map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400/15">
                  <Check className="h-3 w-3 text-emerald-300" />
                </span>
                {t}
              </li>
            ))}
          </ul>

          <div data-h-fade className="mt-9 flex flex-wrap items-center gap-3">
            <PrimaryCta href={home ?? "/register"}>
              {home ? tr(lang, "Open dashboard", "ড্যাশবোর্ড খুলুন") : tr(lang, "Start free", "ফ্রি শুরু করুন")}
            </PrimaryCta>
            <GhostCta href="#how">{tr(lang, "See how it takes orders", "কীভাবে অর্ডার নেয় দেখুন")}</GhostCta>
          </div>

        </div>

        {/* Phone */}
        <div className="relative mx-auto flex h-[700px] w-full max-w-[380px] items-center justify-center [perspective:1600px] lg:mr-0 lg:w-[360px]">
          <div aria-hidden className="absolute h-[440px] w-[440px] rounded-full border border-white/[0.07]" />
          <div aria-hidden className="absolute h-[580px] w-[580px] animate-spin-slow rounded-full border border-dashed border-white/[0.06]" />
          <div aria-hidden className="absolute h-[380px] w-[300px] -translate-x-10 -translate-y-16 rounded-full bg-[#00a3ff]/25 blur-[90px]" />
          <div aria-hidden className="absolute h-[380px] w-[300px] translate-x-12 translate-y-20 rounded-full bg-[#9b1cff]/25 blur-[100px]" />

          <div data-depth="12" className="relative">
            <div data-h-phone>
              <PhoneShell name="Gadget Hub" initials={PAGE}>
                <div data-chat-viewport className="absolute inset-0 overflow-hidden px-3">
                  <div data-chat-track className="space-y-2 pt-3">
                    <p className="pb-1 text-center text-[11px] font-medium text-black/40">11:42 PM</p>
                    <Out data-chat="me">{tr(lang, "Do you have neckbands? How much?", "vai neckband ache? dam koto?")}</Out>
                    <In data-chat="ai" initials={PAGE}>
                      {tr(lang, "Yes, we have them! 🎧 Take a look below 👇", "জি ভাইয়া, আছে! 🎧 নিচের প্রোডাক্টগুলো দেখুন 👇")}
                    </In>
                    <ProductCards
                      data-chat="ai"
                      initials={PAGE}
                      lang={lang}
                      products={[
                        {
                          title: "Wireless Neckband Pro",
                          price: tr(lang, "৳1,850 · 6-month warranty", "৳১,৮৫০ · ৬ মাস ওয়ারেন্টি"),
                          note: tr(lang, "In stock", "স্টকে আছে"),
                          tint: "bg-gradient-to-br from-[#dbeafe] to-[#ede9fe]",
                          image: <Headphones className="h-12 w-12 text-[#1f5bff]" strokeWidth={1.5} />,
                        },
                        {
                          title: "Neckband Lite",
                          price: tr(lang, "৳1,150", "৳১,১৫০"),
                          tint: "bg-gradient-to-br from-[#e0f2fe] to-[#dbeafe]",
                          image: <Headphones className="h-12 w-12 text-[#00a3ff]" strokeWidth={1.5} />,
                        },
                      ]}
                    />
                    <Out data-chat="me" data-tapped="">{tr(lang, "I want this", "এটি নিতে চাই")}</Out>
                    <In data-chat="ai" initials={PAGE}>
                      {tr(
                        lang,
                        "Great choice! Wireless Neckband Pro · ৳1,850\nTo order, send your name, mobile number and full address.",
                        "দারুণ পছন্দ! Wireless Neckband Pro · ৳১,৮৫০\nঅর্ডার করতে আপনার নাম, মোবাইল নম্বর আর পুরো ঠিকানা দিন।",
                      )}
                    </In>
                    <Out data-chat="me">Tanvir Ahmed, 01812345678, House 7, Road 3, Mirpur 10, Dhaka</Out>
                    <In data-chat="ai" initials={PAGE}>
                      {tr(
                        lang,
                        "✅ Order confirmed! 122601042\nNeckband Pro × 1 · ৳1,850\nDelivery (inside Dhaka) · ৳60\nTotal ৳1,910 · Cash on delivery",
                        "✅ অর্ডার কনফার্ম! 122601042\nNeckband Pro × ১ · ৳১,৮৫০\nডেলিভারি (ঢাকার ভিতরে) · ৳৬০\nমোট ৳১,৯১০ · ক্যাশ অন ডেলিভারি",
                      )}
                    </In>
                  </div>
                  <div data-chat-typing="" className="invisible absolute bottom-3 left-3">
                    <TypingBubble initials={PAGE} />
                  </div>
                </div>
              </PhoneShell>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}

/** Highlighted phrase inside hero copy: white text with a soft brand-gradient underline. */
function Hl({ children }: { children: ReactNode }) {
  return (
    <span className="relative whitespace-nowrap font-semibold text-white">
      <span aria-hidden className="absolute inset-x-0 bottom-0.5 -z-0 h-2 rounded-sm bg-gradient-to-r from-[#00a3ff]/35 via-[#1f5bff]/35 to-[#9b1cff]/35" />
      <span className="relative">{children}</span>
    </span>
  );
}
