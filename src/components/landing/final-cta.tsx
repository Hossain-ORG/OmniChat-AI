import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { SplitWords, toBn } from "./primitives";

export function FinalCta({ freeCredits, home }: { freeCredits: number; home: string | null }) {
  return (
    <section className="relative px-3 py-16 sm:px-5 sm:py-24">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] border border-white/10 px-6 py-16 text-center sm:px-12 sm:py-24">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_80%_70%_at_50%_0%,rgb(99_102_241/0.45),transparent_70%)]" />
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_80%_100%,rgb(217_70_239/0.25),transparent_70%)]" />
        <div aria-hidden className="landing-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,#000_20%,transparent_75%)]" />
        <div aria-hidden data-parallax="-80" className="absolute -left-20 top-10 h-40 w-40 rounded-full border border-white/10" />
        <div aria-hidden data-parallax="120" className="absolute -right-10 bottom-0 h-64 w-64 rounded-full border border-dashed border-white/10" />

        <div className="relative">
          <h2 data-split className="mx-auto max-w-3xl font-display text-4xl font-extrabold leading-[1.1] tracking-tight text-white sm:text-6xl">
            <SplitWords text="ইনবক্সের ভিড় সামলাক AI," /> <SplitWords text="আপনি সামলান ব্যবসা।" wordClassName="text-gradient" />
          </h2>
          <p data-reveal className="mx-auto mt-6 max-w-xl text-base text-slate-300 sm:text-lg">
            {toBn(freeCredits)} ফ্রি ক্রেডিটে আজই নিজের পেজে চালিয়ে দেখুন — প্রথম অর্ডারটা হয়তো আজ রাতেই আসবে।
          </p>
          <div data-reveal className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Button asChild size="lg" className="group h-12 rounded-xl bg-white px-7 text-base text-slate-900 shadow-[0_0_40px_-6px_rgb(165_180_252/0.8)] hover:bg-brand-50">
              <Link href={home ?? "/register"}>
                {home ? "ড্যাশবোর্ড খুলুন" : "ফ্রি অ্যাকাউন্ট খুলুন"} <ArrowRight className="transition-transform group-hover:translate-x-1" />
              </Link>
            </Button>
            {!home ? (
              <Button asChild size="lg" variant="ghost" className="h-12 rounded-xl border border-white/15 px-6 text-base text-white hover:bg-white/10 hover:text-white">
                <Link href="/login">আগে থেকেই অ্যাকাউন্ট আছে</Link>
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className="border-t border-white/[0.06] py-12">
      <div className="container flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-sm">
          <Logo dark />
          <p className="mt-4 text-sm leading-relaxed text-slate-500">
            Messenger, Instagram আর ওয়েবসাইটের চ্যাটে উত্তর দেয়, অর্ডার নেয় — বাংলাদেশের অনলাইন ব্যবসার জন্য তৈরি AI সেলস এজেন্ট।
          </p>
        </div>
        <nav className="grid grid-cols-2 gap-x-12 gap-y-2.5 text-sm">
          <a href="#how" className="text-slate-400 hover:text-white">কীভাবে কাজ করে</a>
          <Link href="/register" className="text-slate-400 hover:text-white">ফ্রি অ্যাকাউন্ট</Link>
          <a href="#features" className="text-slate-400 hover:text-white">ফিচার</a>
          <Link href="/login" className="text-slate-400 hover:text-white">লগইন</Link>
          <a href="#pricing" className="text-slate-400 hover:text-white">খরচ</a>
          <a href="#faq" className="text-slate-400 hover:text-white">প্রশ্ন-উত্তর</a>
        </nav>
      </div>
      <div className="container mt-10 flex flex-col gap-2 border-t border-white/[0.06] pt-6 text-xs text-slate-600 sm:flex-row sm:justify-between">
        <p>© {toBn(new Date().getFullYear())} OmniChat AI</p>
        <p>বাংলা · Banglish · English</p>
      </div>
    </footer>
  );
}
