import { Anek_Bangla, Hind_Siliguri, Nunito } from "next/font/google";
import localFont from "next/font/local";

/** English UI text: Nunito, a rounded sans that sits well next to Hind Siliguri. */
export const nunito = Nunito({
  subsets: ["latin"],
  variable: "--font-nunito",
  display: "swap",
});

/** Bangla script (letters, conjuncts, punctuation). */
export const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-hind-siliguri",
  display: "swap",
});

/** Full Anek Bangla face – used by the `.font-bn-num` utility for numeric displays. */
export const anekBangla = Anek_Bangla({
  subsets: ["bengali", "latin"],
  variable: "--font-anek-bangla",
  display: "swap",
  preload: false,
});

/**
 * Anek Bangla restricted to Bengali digits ০-৯ (U+09E6–U+09EF). Placed before Hind Siliguri in the
 * global font stack, so Bangla numbers render in Anek Bangla while Bangla text uses Hind Siliguri.
 */
export const anekDigits = localFont({
  src: [{ path: "../fonts/AnekBangla-Bengali.woff2", weight: "400 700", style: "normal" }],
  variable: "--font-anek-digits",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+09E6-09EF" }],
});

export const fontVariables = [nunito.variable, hindSiliguri.variable, anekBangla.variable, anekDigits.variable].join(" ");
