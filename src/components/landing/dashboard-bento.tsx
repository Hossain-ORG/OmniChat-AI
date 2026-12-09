"use client";

import { useRef, type ReactNode } from "react";
import { Bot, Code2, Coins, Globe, Inbox, Package, PackageCheck, Power, Settings2, ShoppingBag } from "lucide-react";
import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { cn } from "@/lib/utils";
import { gsap, MOTION_OK, useGSAP } from "./gsap";
import { SectionHeading, toBn } from "./primitives";

function Card({ className, icon, label, title, body, children }: { className?: string; icon: ReactNode; label: string; title: string; body: string; children?: ReactNode }) {
  return (
    <div
      data-bento
      data-reveal
      className={cn(
        "group relative overflow-hidden rounded-3xl border border-white/[0.07] bg-white/[0.025] p-6 transition-colors duration-300 hover:border-white/[0.14]",
        className,
      )}
    >
      {/* cursor spotlight */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ background: "radial-gradient(420px circle at var(--mx, 50%) var(--my, 50%), rgb(129 140 248 / 0.12), transparent 60%)" }}
      />
      <div className="relative">
        <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.18em] text-slate-500">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-brand-300">{icon}</span>
          {label}
        </div>
        <h3 className="mt-4 font-display text-xl font-bold text-white">{title}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{body}</p>
        {children ? <div className="mt-5">{children}</div> : null}
      </div>
    </div>
  );
}

const INBOX = [
  { name: "Sadia Islam", text: "অর্ডার কনফার্ম, ধন্যবাদ আপু 💜", channel: "ig", state: "ai", unread: 0 },
  { name: "Mehedi Hasan", text: "vai box ta venge geche…", channel: "fb", state: "human", unread: 2 },
  { name: "Visitor · ওয়েবসাইট", text: "Do you deliver to Sylhet?", channel: "web", state: "ai", unread: 1 },
  { name: "Tanvir Ahmed", text: "01812-345678, Mirpur 10", channel: "fb", state: "order", unread: 0 },
  { name: "Farhana Akter", text: "Kurti ta M size e ase?", channel: "ig", state: "ai", unread: 0 },
] as const;

function ChannelIcon({ c }: { c: "fb" | "ig" | "web" }) {
  if (c === "fb") return <FacebookIcon className="h-3.5 w-3.5 text-[#1877F2]" />;
  if (c === "ig") return <InstagramIcon className="h-3.5 w-3.5 text-pink-400" />;
  return <Globe className="h-3.5 w-3.5 text-brand-300" />;
}

export function DashboardBento() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        // Bars + meters grow when the grid scrolls in
        gsap.fromTo(
          "[data-grow]",
          { scaleX: 0 },
          { scaleX: 1, duration: 1.4, ease: "expo.out", stagger: 0.08, scrollTrigger: { trigger: "[data-bento-grid]", start: "top 70%", once: true } },
        );
        // A fresh message keeps nudging the top inbox row
        gsap.fromTo("[data-inbox-new]", { autoAlpha: 0.35 }, { autoAlpha: 1, duration: 0.9, yoyo: true, repeat: -1, ease: "sine.inOut" });
        // Blinking caret in the embed snippet
        gsap.to("[data-caret]", { autoAlpha: 0, duration: 0.5, repeat: -1, yoyo: true, ease: "steps(1)" });
      });

      // Spotlight follows the cursor inside each card (pointer devices only)
      if (!window.matchMedia("(pointer: fine)").matches || !root.current) return () => mm.revert();
      const cards = gsap.utils.toArray<HTMLElement>("[data-bento]", root.current);
      const handlers = cards.map((card) => {
        const onMove = (e: PointerEvent) => {
          const r = card.getBoundingClientRect();
          card.style.setProperty("--mx", `${e.clientX - r.left}px`);
          card.style.setProperty("--my", `${e.clientY - r.top}px`);
        };
        card.addEventListener("pointermove", onMove);
        return () => card.removeEventListener("pointermove", onMove);
      });
      return () => {
        handlers.forEach((off) => off());
        mm.revert();
      };
    },
    { scope: root },
  );

  return (
    <section id="features" ref={root} className="relative scroll-mt-20 py-24 sm:py-32">
      <div className="container">
        <SectionHeading
          eyebrow="Merchant dashboard"
          title="ইনবক্স থেকে হিসাব —"
          accent="সব এক স্ক্রিনে"
          description="ইনবক্স, অর্ডার, প্রোডাক্ট, চ্যানেল আর ক্রেডিট — সব এক জায়গায়। ফোন থেকেও চলে, ল্যাপটপ থেকেও।"
        />

        <div data-bento-grid className="mt-14 grid gap-4 md:grid-cols-6">
          {/* Inbox */}
          <Card
            className="md:col-span-3 md:row-span-2"
            icon={<Inbox className="h-3.5 w-3.5" />}
            label="Inbox"
            title="সব চ্যানেলের চ্যাট, এক ইনবক্সে"
            body="কোন চ্যাট AI চালাচ্ছে, কোনটায় মানুষ দরকার, কোথায় অর্ডার হলো — এক নজরে। অপঠিত মেসেজ আলাদা করে গোনা থাকে।"
          >
            <div className="space-y-1.5">
              {INBOX.map((c, i) => (
                <div
                  key={c.name}
                  {...(i === 2 ? { "data-inbox-new": "" } : {})}
                  className={cn("flex items-center gap-3 rounded-xl border border-white/[0.05] px-3 py-2.5", c.state === "human" ? "bg-amber-400/[0.06]" : "bg-white/[0.03]")}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-[11px] font-semibold text-slate-200">
                    {c.name
                      .split(" ")
                      .slice(0, 2)
                      .map((p) => p[0])
                      .join("")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <ChannelIcon c={c.channel} />
                      <p className="truncate text-[13px] font-medium text-white">{c.name}</p>
                    </div>
                    <p className="truncate text-[11.5px] text-slate-500">{c.text}</p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
                      c.state === "ai" && "bg-brand-500/15 text-brand-200",
                      c.state === "human" && "bg-amber-400/15 text-amber-300",
                      c.state === "order" && "bg-emerald-400/15 text-emerald-300",
                    )}
                  >
                    {c.state === "ai" ? "AI" : c.state === "human" ? "টিম" : "অর্ডার"}
                  </span>
                  {c.unread ? (
                    <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand-500 px-1 font-bn-num text-[10px] font-bold text-white">
                      {toBn(c.unread)}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          </Card>

          {/* Orders */}
          <Card
            className="md:col-span-3"
            icon={<ShoppingBag className="h-3.5 w-3.5" />}
            label="Orders"
            title="প্রতিটা অর্ডার, গোছানো"
            body="চ্যাট থেকে আসা অর্ডার সাথে সাথে এখানে। এক ক্লিকে কনফার্ম বা বাতিল — বাতিল করলে স্টক নিজে ফেরত যায়।"
          >
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "Pending", n: 7, cls: "text-amber-300", bar: "bg-amber-400", w: "w-[45%]" },
                { label: "Confirmed", n: 16, cls: "text-emerald-300", bar: "bg-emerald-400", w: "w-full" },
                { label: "Cancelled", n: 2, cls: "text-rose-300", bar: "bg-rose-400", w: "w-[14%]" },
              ].map((s) => (
                <div key={s.label} className="rounded-xl border border-white/[0.05] bg-white/[0.03] p-3">
                  <p className={cn("text-[10.5px] font-medium uppercase tracking-wider", s.cls)}>{s.label}</p>
                  <p className="mt-1 font-bn-num text-2xl font-bold text-white">
                    <span data-counter={s.n} data-bn="">
                      {toBn(s.n)}
                    </span>
                  </p>
                  <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                    <div data-grow className={cn("h-full origin-left rounded-full", s.bar, s.w)} />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Products */}
          <Card
            className="md:col-span-3"
            icon={<Package className="h-3.5 w-3.5" />}
            label="Products"
            title="ক্যাটালগই AI-এর জ্ঞান"
            body="দাম, স্টক, সাইজ-রং আর বর্ণনা দিন — AI ঠিক এগুলোই বলবে। কোনো প্রোডাক্ট লুকাতে চাইলে এক টগলে বন্ধ।"
          >
            <div className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.05] bg-white/[0.02]">
              {[
                { t: "Wireless Neckband Pro", p: "৳১,৮৫০", s: 12, on: true },
                { t: "Smart Watch S9", p: "৳৩,৪৯০", s: 4, on: true },
                { t: "20000mAh Power Bank", p: "৳২,২০০", s: 0, on: false },
              ].map((r) => (
                <div key={r.t} className="flex items-center gap-3 px-3 py-2.5 text-[12.5px]">
                  <span className="min-w-0 flex-1 truncate text-slate-200">{r.t}</span>
                  <span className="font-medium text-white">{r.p}</span>
                  <span className={cn("w-16 text-right text-[11px]", r.s ? "text-emerald-300" : "text-rose-300")}>{r.s ? `স্টক ${toBn(r.s)}` : "স্টক শেষ"}</span>
                  <span className={cn("relative h-4 w-7 rounded-full", r.on ? "bg-brand-500" : "bg-white/15")}>
                    <span className={cn("absolute top-0.5 h-3 w-3 rounded-full bg-white", r.on ? "left-[14px]" : "left-0.5")} />
                  </span>
                </div>
              ))}
            </div>
          </Card>

          {/* Credits */}
          <Card
            className="md:col-span-2"
            icon={<Coins className="h-3.5 w-3.5" />}
            label="Credits"
            title="প্রতিটা ক্রেডিটের হিসাব"
            body="কোন উত্তরে কত গেল, কবে রিচার্জ হলো — সব লেখা থাকে।"
          >
            <div className="space-y-3">
              <div>
                <div className="mb-1.5 flex justify-between text-[11px] text-slate-400">
                  <span>ফ্রি</span>
                  <span className="font-bn-num text-slate-200">৪৫ / ১০০</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                  <div data-grow className="h-full w-[45%] origin-left rounded-full bg-gradient-to-r from-brand-400 to-violet-400" />
                </div>
              </div>
              <div>
                <div className="mb-1.5 flex justify-between text-[11px] text-slate-400">
                  <span>পেইড</span>
                  <span className="font-bn-num text-slate-200">৫০০</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                  <div data-grow className="h-full w-[85%] origin-left rounded-full bg-gradient-to-r from-fuchsia-400 to-pink-400" />
                </div>
              </div>
              <div className="space-y-1 pt-1 text-[11.5px]">
                <div className="flex justify-between text-slate-400">
                  <span>AI উত্তর · Messenger</span>
                  <span className="font-bn-num text-rose-300">−১</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>রিচার্জ</span>
                  <span className="font-bn-num text-emerald-300">+৫০০</span>
                </div>
              </div>
            </div>
          </Card>

          {/* Channels */}
          <Card
            className="md:col-span-2"
            icon={<Code2 className="h-3.5 w-3.5" />}
            label="Channels"
            title="ওয়েবসাইটে এক লাইন"
            body="Messenger আর Instagram পেজ কানেক্ট করুন, সাইটে বসান একটা স্ক্রিপ্ট।"
          >
            <pre className="overflow-hidden whitespace-pre-wrap break-all rounded-xl border border-white/[0.06] bg-black/40 p-3 font-mono text-[10.5px] leading-relaxed text-slate-400">
              <span className="text-pink-300">&lt;script</span> <span className="text-sky-300">src</span>=<span className="text-emerald-300">&quot;…/widget.js&quot;</span>{" "}
              <span className="text-sky-300">data-key</span>=<span className="text-emerald-300">&quot;pk_live…&quot;</span>
              <span className="text-pink-300">&gt;&lt;/script&gt;</span>
              <span data-caret className="ml-0.5 inline-block h-3 w-1.5 translate-y-0.5 bg-brand-300" />
            </pre>
          </Card>

          {/* Business rules */}
          <Card
            className="md:col-span-2"
            icon={<Settings2 className="h-3.5 w-3.5" />}
            label="Business rules"
            title="আপনার নিয়ম, AI-এর মুখে"
            body="ডেলিভারি চার্জ, পেমেন্ট আর রিটার্ন পলিসি — একবার লিখে দিন।"
          >
            <div className="space-y-1.5 text-[12px]">
              {[
                ["ঢাকার ভিতরে", "৳৬০"],
                ["ঢাকার বাইরে", "৳১২০"],
                ["পেমেন্ট", "COD · bKash"],
                ["রিটার্ন", "৭ দিনের মধ্যে"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between rounded-lg bg-white/[0.03] px-3 py-1.5">
                  <span className="text-slate-400">{k}</span>
                  <span className="font-medium text-white">{v}</span>
                </div>
              ))}
            </div>
          </Card>

          {/* Order memory */}
          <Card
            className="md:col-span-3"
            icon={<PackageCheck className="h-3.5 w-3.5" />}
            label="Customer memory"
            title="আগের কথা আর আগের অর্ডার মনে রাখে"
            body="একই গ্রাহক আবার লিখলে AI আগের কথোপকথন আর তার অর্ডারগুলো দেখে উত্তর দেয় — “আমার অর্ডার কোথায়?” জিজ্ঞেস করলেই স্ট্যাটাস বলে দেয়।"
          >
            <div className="space-y-2 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3 text-[12px]">
              <div className="flex justify-end">
                <span className="rounded-2xl rounded-br-md bg-gradient-to-br from-brand-500 to-violet-600 px-3 py-1.5 text-white">amar order er ki obostha?</span>
              </div>
              <div className="flex">
                <span className="rounded-2xl rounded-bl-md bg-white/[0.07] px-3 py-1.5 text-slate-100">অর্ডার #১০৪২ কনফার্ম হয়েছে ✅ শীঘ্রই Mirpur 10-এ পৌঁছে যাবে।</span>
              </div>
            </div>
          </Card>

          {/* AI master switch */}
          <Card
            className="md:col-span-3"
            icon={<Power className="h-3.5 w-3.5" />}
            label="Control"
            title="নিয়ন্ত্রণ সবসময় আপনার হাতে"
            body="এক সুইচে পুরো দোকানের AI বন্ধ বা চালু। নির্দিষ্ট কোনো চ্যাট চাইলে শুধু সেটাই নিজের হাতে নিন।"
          >
            <div className="flex items-center justify-between rounded-xl border border-white/[0.05] bg-white/[0.03] px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500/15 text-brand-200">
                  <Bot className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[13px] font-semibold text-white">AI অটো-রিপ্লাই</p>
                  <p className="text-[11px] text-emerald-300">চালু · সব চ্যানেলে</p>
                </div>
              </div>
              <span className="relative h-6 w-11 rounded-full bg-brand-500 shadow-[0_0_20px_rgb(99_102_241/0.6)]">
                <span className="absolute left-[22px] top-0.5 h-5 w-5 rounded-full bg-white" />
              </span>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}
