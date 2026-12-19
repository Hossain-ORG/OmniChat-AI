"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { tr, type Lang } from "./ui";

/** Floating bottom-left button that appears after scrolling down and glides back to the top. */
export function BackToTop({ lang }: { lang: Lang }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setShow(window.scrollY > window.innerHeight * 0.8);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const toTop = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    if (window.location.hash) history.replaceState(null, "", window.location.pathname + window.location.search);
  };

  return (
    <button
      type="button"
      onClick={toTop}
      aria-label={tr(lang, "Back to top", "উপরে যান")}
      title={tr(lang, "Back to top", "উপরে যান")}
      tabIndex={show ? 0 : -1}
      aria-hidden={!show}
      className={cn(
        "group fixed bottom-5 left-5 z-40 flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-[#0b1020]/80 text-white shadow-[0_10px_30px_-8px_rgba(31,91,255,0.6)] backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:border-transparent hover:bg-gradient-to-br hover:from-[#0a7cff] hover:to-[#0b35c8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:bottom-6 sm:left-6",
        show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0",
      )}
    >
      <ArrowUp className="h-5 w-5 transition-transform duration-300 group-hover:-translate-y-0.5" />
    </button>
  );
}
