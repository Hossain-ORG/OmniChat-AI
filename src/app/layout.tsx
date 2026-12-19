import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TopLoader } from "@/components/shared/top-loader";
import { fontVariables } from "./fonts";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import { env } from "@/lib/env";
import { getLang } from "@/lib/i18n-server";
import { SITE_DESCRIPTION, SITE_KEYWORDS, SITE_NAME, SITE_OG_IMAGE, SITE_OPEN_GRAPH, SITE_TITLE } from "@/lib/seo";
import "./globals.css";
import "./theme-light.css";

export const metadata: Metadata = {
  metadataBase: new URL(env.appUrl),
  title: { default: SITE_TITLE, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: SITE_KEYWORDS,
  authors: [{ name: SITE_NAME }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  category: "business",
  formatDetection: { telephone: false, email: false, address: false },
  openGraph: {
    ...SITE_OPEN_GRAPH,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [SITE_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [SITE_OG_IMAGE.url],
  },
  // Google Search Console "HTML tag" code, if set (only the content value).
  ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
};

export const viewport: Viewport = { themeColor: "#1f5bff" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const lang = await getLang();
  return (
    // translate="no": the app is bilingual itself. Browser auto-translate (Chrome/Edge) rewrites text nodes,
    // and React then crashes on the next update ("client-side exception" after saving a form).
    <html lang={lang} className={fontVariables} translate="no" suppressHydrationWarning>
      <head>
        <meta name="google" content="notranslate" />
        {/* Meta Business domain verification for aialap.com (Business settings → Brand safety → Domains). */}
        <meta name="facebook-domain-verification" content="0k05ufsyf4dah3drl39dbygci066xr" />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-screen">
        <TopLoader />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
