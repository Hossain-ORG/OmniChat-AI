"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { cn } from "@/lib/utils";

export type LegalLang = "en" | "bn";

type Copy = { title: string; updated: string; back: string; body: ReactNode };

/** Shared frame for the Privacy Policy / Terms pages with an English ⇄ বাংলা switch (English by default). */
export function LegalShell({ en, bn, initialLang = "en" }: { en: Copy; bn: Copy; initialLang?: LegalLang }) {
  const [lang, setLang] = useState<LegalLang>(initialLang);
  const c = lang === "bn" ? bn : en;

  const choose = (next: LegalLang) => {
    setLang(next);
    const url = new URL(window.location.href);
    if (next === "en") url.searchParams.delete("lang");
    else url.searchParams.set("lang", next);
    window.history.replaceState(null, "", url);
  };

  return (
    <div className="min-h-screen bg-[#050608] px-4 py-10 text-slate-200 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <Logo href="/" full />
          <div role="group" aria-label="Language" className="flex rounded-full border border-white/10 bg-white/[0.03] p-1 text-sm">
            {(
              [
                ["en", "English"],
                ["bn", "বাংলা"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={lang === value}
                onClick={() => choose(value)}
                className={cn(
                  "rounded-full px-4 py-1.5 font-medium transition-colors",
                  lang === value ? "bg-primary text-white shadow" : "text-slate-400 hover:text-white",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <article lang={lang} className="space-y-8 rounded-2xl border border-white/10 bg-white/[0.02] p-6 sm:p-10">
          <div className="space-y-2 border-b border-white/10 pb-6">
            <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
              <ArrowLeft className="h-4 w-4" /> {c.back}
            </Link>
            <h1 className="text-3xl font-bold tracking-tight text-white">{c.title}</h1>
            <p className="text-sm text-slate-400">{c.updated}</p>
          </div>
          {c.body}
        </article>
      </div>
    </div>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 text-[15px] leading-relaxed text-slate-300">
      <h2 className="text-lg font-semibold text-white">{title}</h2>
      {children}
    </section>
  );
}

export function LegalList({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-5">{children}</ul>;
}
