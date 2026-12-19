import type { ReactNode } from "react";
import { CheckCircle2 } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { LangSwitch } from "@/components/shared/lang-switch";
import { pick, type Lang } from "@/lib/i18n";

const points = (lang: Lang) =>
  pick(
    lang,
    [
      "The AI replies in Bangla, Banglish and English",
      "Books orders straight from the chat",
      "Replies to every Facebook and Instagram comment by name",
      "Messenger and Instagram in one inbox",
    ],
    [
      "বাংলা, Banglish আর English-এ AI উত্তর দেয়",
      "চ্যাট থেকেই অর্ডার বুক করে",
      "Facebook আর Instagram-এর প্রতিটি কমেন্টে নাম ধরে রিপ্লাই",
      "Messenger আর Instagram এক ইনবক্সে",
    ],
  );

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  lang,
}: {
  title: string;
  subtitle: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  lang: Lang;
}) {
  const t = (en: string, bn: string) => pick(lang, en, bn);
  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <section className="relative hidden overflow-hidden bg-[#050608] text-white lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-10 xl:px-16">
        <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_15%_10%,rgb(31_91_255/0.35),transparent),radial-gradient(50%_45%_at_95%_85%,rgb(0_163_255/0.2),transparent),radial-gradient(40%_40%_at_60%_40%,rgb(155_28_255/0.18),transparent)]" />
        <div aria-hidden className="hm-grid absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_70%_60%_at_40%_40%,#000_20%,transparent_100%)]" />

        <div className="relative">
          <Logo full />
        </div>

        <div className="relative max-w-lg py-10">
          <p className="font-display text-4xl font-bold leading-[1.25] tracking-tight xl:text-[2.75rem]">
            {t("Your AI sales assistant", "আপনার AI সেলস অ্যাসিস্ট্যান্ট,")}{" "}
            <span className="hm-grad -my-[0.3em] inline-block py-[0.3em] pr-[0.08em]">{t("that never sleeps.", "যে কখনো ঘুমায় না।")}</span>
          </p>
          <p className="mt-4 text-lg text-slate-300">
            {t("Answers customer questions and books orders, all automatically. 24/7.", "কাস্টমারের প্রশ্নের উত্তর, অর্ডার বুকিং, সব অটোমেটিক। ২৪/৭।")}
          </p>
          <ul className="mt-8 space-y-3.5">
            {points(lang).map((p) => (
              <li key={p} className="flex items-center gap-3 text-[15px] text-slate-200">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-400/15">
                  <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-slate-500">
          © {new Date().getFullYear()} Aialap · {t("Built for online businesses in Bangladesh", "বাংলাদেশের অনলাইন ব্যবসার জন্য তৈরি")}
        </p>
      </section>

      <section className="app-backdrop flex items-center justify-center bg-background px-4 py-10 sm:px-8">
        <div className="w-full max-w-md animate-fade-up">
          <div className="mb-10 flex items-center justify-between gap-4 lg:mb-8 lg:justify-end">
            <span className="lg:hidden">
              <Logo full />
            </span>
            <LangSwitch lang={lang} />
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">{title}</h1>
          <div className="mt-2 text-[15px] text-muted-foreground">{subtitle}</div>
          <div className="mt-8">{children}</div>
          {footer ? <div className="mt-8 text-center text-sm text-muted-foreground">{footer}</div> : null}
        </div>
      </section>
    </main>
  );
}
