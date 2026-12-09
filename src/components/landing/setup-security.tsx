import { FileCheck2, KeyRound, LockKeyhole, ReceiptText, ShieldCheck } from "lucide-react";
import { SectionHeading, toBn } from "./primitives";

const STEPS = [
  { title: "অ্যাকাউন্ট খুলুন", body: "Google দিয়ে এক ক্লিকে, অথবা ইমেইল-পাসওয়ার্ডে। দোকান নিজে থেকেই তৈরি হয়ে যায়।" },
  { title: "প্রোডাক্ট তুলুন", body: "নাম, দাম, স্টক, সাইজ-রং আর ছোট্ট বর্ণনা — এটুকুই AI-এর পাঠ্যবই।" },
  { title: "নিয়ম লিখে দিন", body: "ডেলিভারি চার্জ, পেমেন্ট আর রিটার্ন পলিসি, উত্তরের ভাষা আর বিশেষ নির্দেশনা।" },
  { title: "চ্যানেল জুড়ুন", body: "Facebook পেজ আর Instagram কানেক্ট করুন, ওয়েবসাইটে বসান এক লাইনের স্ক্রিপ্ট।" },
  { title: "টেস্ট করে লাইভ", body: "ড্যাশবোর্ডের প্রিভিউ চ্যাটে নিজে গ্রাহক সেজে দেখুন — তারপর গ্রাহকদের জন্য খুলে দিন।" },
];

export function Setup() {
  return (
    <section className="relative py-24 sm:py-32">
      <div className="container">
        <SectionHeading
          eyebrow="Onboarding"
          title="সাইন আপ থেকে প্রথম অর্ডার —"
          accent="এক বসাতেই"
          description="কোনো ডেভেলপার লাগবে না — প্রতিটা ধাপ ড্যাশবোর্ডে একটা ফর্ম পূরণের মতোই সহজ।"
        />

        <div className="relative mt-16">
          <div aria-hidden className="absolute left-0 right-0 top-[19px] hidden h-px bg-white/[0.08] lg:block">
            <div data-scrub-x className="h-full w-full origin-left bg-gradient-to-r from-brand-400 via-violet-400 to-fuchsia-400" />
          </div>
          <ol className="grid gap-8 sm:grid-cols-2 lg:grid-cols-5 lg:gap-6">
            {STEPS.map((s, i) => (
              <li key={s.title} data-reveal className="relative">
                <span
                  className={
                    i === STEPS.length - 1
                      ? "relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-fuchsia-500 font-bn-num text-sm font-bold text-white shadow-[0_0_30px_rgb(168_85_247/0.6)]"
                      : "relative flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#0d0e22] font-bn-num text-sm font-bold text-white"
                  }
                >
                  {toBn(i + 1)}
                </span>
                <p className="mt-5 font-display text-lg font-bold text-white">{s.title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

const TRUST = [
  { icon: ShieldCheck, title: "প্রতিটা দোকান আলাদা", body: "প্রতিটা ব্যবসার প্রোডাক্ট, চ্যাট আর অর্ডার আলাদা ওয়ার্কস্পেসে — অন্য কোনো দোকান কখনো দেখতে পায় না।" },
  { icon: FileCheck2, title: "যাচাই করা মেসেজ", body: "Meta থেকে আসা প্রতিটা মেসেজের সিগনেচার মিলিয়ে তবেই নেওয়া হয় — নকল রিকোয়েস্ট ঢুকতে পারে না।" },
  { icon: KeyRound, title: "পাসওয়ার্ড কখনো চাই না", body: "Facebook বা Instagram-এর পাসওয়ার্ড লাগে না। শুধু পেজ কানেক্ট করার টোকেন, যা আপনি যেকোনো সময় বাতিল করতে পারেন।" },
  { icon: LockKeyhole, title: "নিরাপদ লগইন", body: "Google সাইন-ইন, অথবা হ্যাশ করে রাখা পাসওয়ার্ড, সাথে সাইন করা সেশন — লগইন চুরি করা কঠিন।" },
  { icon: ReceiptText, title: "স্বচ্ছ হিসাব", body: "প্রতিটা ক্রেডিট কোথায় খরচ হলো, কবে যোগ হলো — পুরো লেজার আপনার চোখের সামনে।" },
];

export function Security() {
  return (
    <section className="relative py-24 sm:py-32">
      <div className="container">
        <SectionHeading
          eyebrow="Trust & safety"
          title="আপনার দোকানের তথ্য"
          accent="থাকে তালাবদ্ধ"
          description="কোথায় কী থাকে, কে দেখতে পায় — কোনো লুকোছাপা ছাড়া।"
        />
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {TRUST.map((t) => (
            <div key={t.title} data-reveal className="group rounded-3xl border border-white/[0.07] bg-white/[0.025] p-5 transition-colors hover:border-brand-400/30 hover:bg-brand-500/[0.04]">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-brand-300 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:rotate-[-6deg]">
                <t.icon className="h-[18px] w-[18px]" />
              </span>
              <p className="mt-5 font-display text-[17px] font-bold text-white">{t.title}</p>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-400">{t.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
