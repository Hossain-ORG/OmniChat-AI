import type { ReactNode } from "react";
import { CheckCircle2 } from "lucide-react";
import { Logo } from "@/components/shared/logo";

const POINTS = [
  "AI replies in Bangla, Banglish & English",
  "Books orders automatically from chat",
  "Replies to every Facebook & Instagram comment by name",
  "Messenger & Instagram in one inbox",
];

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <section className="relative hidden overflow-hidden bg-[#050608] p-10 text-white lg:flex lg:flex-col">
        <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_15%_10%,rgb(26_123_255/0.35),transparent),radial-gradient(50%_45%_at_95%_85%,rgb(255_79_139/0.22),transparent),radial-gradient(40%_40%_at_60%_40%,rgb(139_92_255/0.18),transparent)]" />
        <div className="relative">
          <Logo dark />
        </div>
        <div className="relative mt-auto max-w-md">
          <p className="text-4xl font-semibold leading-tight tracking-tight">Your AI sales assistant that <span className="bg-gradient-to-r from-[#5ea2ff] via-[#a78bff] to-[#ff7aa8] bg-clip-text text-transparent">never sleeps.</span></p>
          <p lang="bn" className="mt-3 text-lg text-slate-300">
            কাস্টমারের প্রশ্নের উত্তর, অর্ডার বুকিং — সব অটোমেটিক। ২৪/৭।
          </p>
          <ul className="mt-8 space-y-3">
            {POINTS.map((p) => (
              <li key={p} className="flex items-center gap-3 text-sm text-slate-200">
                <CheckCircle2 className="h-4 w-4 text-[#22d3a6]" /> {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative mt-12 text-xs text-slate-500">© {new Date().getFullYear()} OmniChat AI · Built for Bangladeshi f-commerce</p>
      </section>
      <section className="app-backdrop flex items-center justify-center bg-background px-4 py-10 sm:px-8">
        <div className="w-full max-w-md animate-fade-up">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-white">{title}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>
          <div className="mt-8">{children}</div>
          <div className="mt-8 text-center text-sm text-muted-foreground">{footer}</div>
        </div>
      </section>
    </main>
  );
}
