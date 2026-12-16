/**
 * Light / dark / system theme for the panels (/admin and /dashboard). The marketing and sign-in
 * pages stay dark. The choice lives in localStorage; "system" follows the device setting.
 */
export const THEME_KEY = "aialap-theme";
export const THEME_PREFS = ["system", "light", "dark"] as const;
export type ThemePref = (typeof THEME_PREFS)[number];

/** Pages that follow the theme. */
export const THEMED_PATH = /^\/(admin|dashboard)(\/|$)/;

export function readThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

export function systemPrefersLight(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: light)").matches;
}

/** Puts `html.light` on or off for the current page. */
export function applyTheme(pref: ThemePref, themed = THEMED_PATH.test(window.location.pathname)): void {
  const light = themed && (pref === "light" || (pref === "system" && systemPrefersLight()));
  document.documentElement.classList.toggle("light", light);
  document.documentElement.style.colorScheme = light ? "light" : "dark";
}

/**
 * Runs in <head> before the page paints, so a light page never flashes dark.
 * Kept as plain ES5 text; it mirrors applyTheme above.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var p=location.pathname;var themed=${THEMED_PATH.toString()}.test(p);var t=localStorage.getItem("${THEME_KEY}");var light=themed&&(t==="light"||(t!=="dark"&&window.matchMedia("(prefers-color-scheme: light)").matches));if(light){document.documentElement.classList.add("light");document.documentElement.style.colorScheme="light";}}catch(e){}})();`;
