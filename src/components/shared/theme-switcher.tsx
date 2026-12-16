"use client";

import { useEffect, useState } from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { THEME_KEY, applyTheme, readThemePref, type ThemePref } from "@/lib/theme";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const OPTIONS: Array<{ value: ThemePref; bn: string; en: string; icon: typeof Sun }> = [
  { value: "system", bn: "সিস্টেম অনুযায়ী", en: "System", icon: Monitor },
  { value: "light", bn: "লাইট", en: "Light", icon: Sun },
  { value: "dark", bn: "ডার্ক", en: "Dark", icon: Moon },
];

/**
 * The header's theme menu, and the one place that keeps `html.light` right while a panel is open:
 * it follows the device when set to "system", and hands the page back to dark when the panel closes.
 */
export function ThemeSwitcher({ lang }: { lang: Lang }) {
  const bn = lang === "bn";
  const [pref, setPref] = useState<ThemePref>("system");
  const [light, setLight] = useState(false);

  useEffect(() => {
    const p = readThemePref();
    setPref(p);
    applyTheme(p, true);
    setLight(document.documentElement.classList.contains("light"));
    // Leaving the panel (sign-out, home page): the rest of the site is dark.
    return () => applyTheme("dark", false);
  }, []);

  useEffect(() => {
    if (pref !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => {
      applyTheme("system", true);
      setLight(document.documentElement.classList.contains("light"));
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [pref]);

  // Another tab changed it.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== THEME_KEY) return;
      const p = readThemePref();
      setPref(p);
      applyTheme(p, true);
      setLight(document.documentElement.classList.contains("light"));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const choose = (p: ThemePref) => {
    try {
      if (p === "system") localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, p);
    } catch {
      // private mode: still switch for this visit
    }
    setPref(p);
    applyTheme(p, true);
    setLight(document.documentElement.classList.contains("light"));
  };

  const Icon = pref === "system" ? Monitor : light ? Sun : Moon;
  const label = bn ? "থিম বদলান" : "Change theme";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Icon className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48 p-1.5">
        <DropdownMenuLabel className="px-2 py-1.5 text-xs">{bn ? "থিম" : "Theme"}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {OPTIONS.map((o) => (
          <DropdownMenuItem key={o.value} onSelect={() => choose(o.value)} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm">
            <o.icon className="h-4 w-4 text-muted-foreground" />
            <span className="flex-1">{bn ? o.bn : o.en}</span>
            {pref === o.value && <Check className="h-4 w-4 text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
