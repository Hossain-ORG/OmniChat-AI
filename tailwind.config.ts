import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

const BRAND = {
  50: "#EBF2FF",
  100: "#D6E4FF",
  200: "#ADC8FF",
  300: "#7FA6FF",
  400: "#4F80FF",
  500: "#1F5BFF",
  600: "#0A3FF0",
  700: "#0832C4",
  800: "#0B2A99",
  900: "#0E2577",
  950: "#0A1A52",
};

const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: "1.5rem", screens: { "2xl": "1280px" } },
    extend: {
      fontFamily: {
        // English → Archivo, Bengali digits → Anek Bangla (unicode-range face), other Bengali → Hind Siliguri
        sans: [
          "var(--font-archivo)",
          '"Archivo Fallback"',
          "var(--font-anek-digits)",
          "var(--font-hind-siliguri)",
          "system-ui",
          "sans-serif",
        ],
        bangla: ["var(--font-anek-digits)", "var(--font-hind-siliguri)", "var(--font-archivo)", "sans-serif"],
        // Display headings: Archivo for Latin, Anek Bangla for Bengali (bold, condensed-friendly)
        display: ["var(--font-archivo)", "\"Archivo Fallback\"", "var(--font-anek-bangla)", "var(--font-hind-siliguri)", "system-ui", "sans-serif"],
        "bn-num": ["var(--font-anek-bangla)", "var(--font-hind-siliguri)", "var(--font-archivo)", "sans-serif"],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: { DEFAULT: "hsl(var(--primary))", foreground: "hsl(var(--primary-foreground))" },
        secondary: { DEFAULT: "hsl(var(--secondary))", foreground: "hsl(var(--secondary-foreground))" },
        destructive: { DEFAULT: "hsl(var(--destructive))", foreground: "hsl(var(--destructive-foreground))" },
        success: { DEFAULT: "hsl(var(--success))", foreground: "hsl(var(--success-foreground))" },
        warning: { DEFAULT: "hsl(var(--warning))", foreground: "hsl(var(--warning-foreground))" },
        muted: { DEFAULT: "hsl(var(--muted))", foreground: "hsl(var(--muted-foreground))" },
        accent: { DEFAULT: "hsl(var(--accent))", foreground: "hsl(var(--accent-foreground))" },
        popover: { DEFAULT: "hsl(var(--popover))", foreground: "hsl(var(--popover-foreground))" },
        card: { DEFAULT: "hsl(var(--card))", foreground: "hsl(var(--card-foreground))" },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar))",
          foreground: "hsl(var(--sidebar-foreground))",
          muted: "hsl(var(--sidebar-muted))",
          accent: "hsl(var(--sidebar-accent))",
          border: "hsl(var(--sidebar-border))",
        },
        // Aialap logo palette: cyan #00A3FF → blue #1F5BFF → purple #9B1CFF
        brand: BRAND,
        // Legacy `indigo-*` classes follow the logo blue.
        indigo: BRAND,
        "brand-cyan": "#00A3FF",
        "brand-purple": "#9B1CFF",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      boxShadow: {
        soft: "0 1px 2px 0 rgb(15 23 42 / 0.04), 0 1px 3px 0 rgb(15 23 42 / 0.06)",
        elevated: "0 10px 30px -12px rgb(15 23 42 / 0.18), 0 4px 10px -6px rgb(15 23 42 / 0.08)",
        glow: "0 0 0 1px rgb(31 91 255 / 0.12), 0 8px 24px -8px rgb(31 91 255 / 0.45)",
      },
      keyframes: {
        "fade-up": { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        marquee: { from: { transform: "translateX(0)" }, to: { transform: "translateX(-50%)" } },
        "marquee-reverse": { from: { transform: "translateX(-50%)" }, to: { transform: "translateX(0)" } },
        "spin-slow": { to: { transform: "rotate(360deg)" } },
        blink: { "0%,100%": { opacity: "1" }, "50%": { opacity: "0" } },
      },
      animation: {
        "fade-up": "fade-up 0.35s ease-out both",
        marquee: "marquee var(--marquee-duration, 40s) linear infinite",
        "marquee-reverse": "marquee-reverse var(--marquee-duration, 40s) linear infinite",
        "spin-slow": "spin-slow 14s linear infinite",
        blink: "blink 1s steps(1) infinite",
      },
    },
  },
  plugins: [animate],
};

export default config;
