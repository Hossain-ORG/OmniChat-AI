"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Menu } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "#how", label: "কীভাবে কাজ করে" },
  { href: "#features", label: "ফিচার" },
  { href: "#pricing", label: "খরচ" },
  { href: "#faq", label: "প্রশ্ন-উত্তর" },
];

export function LandingNav({ home }: { home: string | null }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5">
      <div
        className={cn(
          "mx-auto flex h-14 max-w-6xl items-center justify-between rounded-2xl px-3 transition-all duration-500 sm:px-4",
          scrolled ? "border border-white/10 bg-[#0a0b1e]/75 shadow-[0_12px_40px_-12px_rgb(0_0_0/0.7)] backdrop-blur-xl" : "border border-transparent",
        )}
      >
        <Logo dark />
        <nav className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="rounded-lg px-3 py-2 text-sm text-slate-400 transition-colors hover:bg-white/5 hover:text-white">
              {l.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {home ? (
            <Button asChild className="rounded-xl">
              <Link href={home}>
                ড্যাশবোর্ড খুলুন <ArrowRight />
              </Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" className="hidden rounded-xl text-slate-300 hover:bg-white/5 hover:text-white sm:inline-flex">
                <Link href="/login">লগইন</Link>
              </Button>
              <Button asChild className="rounded-xl bg-white text-slate-900 shadow-[0_0_24px_-4px_rgb(165_180_252/0.7)] hover:bg-brand-50">
                <Link href="/register">
                  ফ্রি শুরু করুন <ArrowRight />
                </Link>
              </Button>
            </>
          )}
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button size="icon" variant="ghost" className="text-slate-300 hover:bg-white/5 hover:text-white md:hidden" aria-label="মেনু খুলুন">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72 border-white/10 bg-[#0a0b1e] text-slate-200">
              <SheetHeader>
                <SheetTitle className="text-left text-white">মেনু</SheetTitle>
              </SheetHeader>
              <nav className="mt-6 flex flex-col gap-1">
                {LINKS.map((l) => (
                  <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-3 text-base text-slate-300 hover:bg-white/5 hover:text-white">
                    {l.label}
                  </a>
                ))}
                {!home ? (
                  <Link href="/login" className="rounded-lg px-3 py-3 text-base text-slate-300 hover:bg-white/5 hover:text-white">
                    লগইন
                  </Link>
                ) : null}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
