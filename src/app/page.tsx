import { localizePackages } from "@/lib/i18n";
import type { Metadata } from "next";
import { getCurrentUser, homePathFor } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import type { Lang } from "@/lib/i18n";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { CommentsFeature } from "@/components/home/comments";
import { ChatToOrder, Features, HandoffAndTeach, Stats } from "@/components/home/features";
import { Hero, HomeNav } from "@/components/home/hero";
import type { HomeViewer } from "@/components/home/user-menu";
import { Compare, Faq, FinalCta, HomeFooter, Pricing, Security, Setup, faqItems } from "@/components/home/info";
import { SITE_DESCRIPTION, SITE_DESCRIPTION_EN, SITE_NAME, SITE_OG_IMAGE, SITE_OPEN_GRAPH, SITE_TITLE, SITE_TITLE_EN } from "@/lib/seo";
import { BackToTop } from "@/components/home/back-to-top";
import { HomeMotion } from "@/components/home/motion";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const en = (await getLang()) === "en";
  return {
    // Absolute so the root "%s · Aialap" template doesn't repeat the brand.
    title: { absolute: en ? SITE_TITLE_EN : SITE_TITLE },
    description: en ? SITE_DESCRIPTION_EN : SITE_DESCRIPTION,
    alternates: { canonical: "/" },
    openGraph: { ...SITE_OPEN_GRAPH, url: "/", title: SITE_TITLE, description: SITE_DESCRIPTION, images: [SITE_OG_IMAGE] },
    twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION, images: [SITE_OG_IMAGE.url] },
  };
}

type Contact = { supportPhone: string | null; supportEmail: string | null; facebookUrl: string | null; youtubeUrl: string | null } | null;

/** schema.org graph: Organization + WebSite + SoftwareApplication (with BDT credit packs) + FAQPage. */
function landingJsonLd(packages: { name: string; amountBdt: number; credits: number }[], contact: Contact, freeCredits: number, lang: Lang) {
  const base = env.appUrl;
  const sameAs = [contact?.facebookUrl, contact?.youtubeUrl].filter((u): u is string => !!u && /^https?:\/\//.test(u));
  const contactPoint =
    contact?.supportPhone || contact?.supportEmail
      ? [
          {
            "@type": "ContactPoint",
            contactType: "customer support",
            ...(contact.supportPhone ? { telephone: contact.supportPhone } : {}),
            ...(contact.supportEmail ? { email: contact.supportEmail } : {}),
            areaServed: "BD",
            availableLanguage: ["bn", "en"],
          },
        ]
      : undefined;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${base}/#organization`,
        name: SITE_NAME,
        url: `${base}/`,
        logo: { "@type": "ImageObject", url: `${base}/icon.png` },
        ...(sameAs.length ? { sameAs } : {}),
        ...(contactPoint ? { contactPoint } : {}),
      },
      {
        "@type": "WebSite",
        "@id": `${base}/#website`,
        url: `${base}/`,
        name: SITE_NAME,
        description: SITE_DESCRIPTION,
        inLanguage: lang === "en" ? "en" : "bn-BD",
        publisher: { "@id": `${base}/#organization` },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${base}/#app`,
        name: SITE_NAME,
        url: `${base}/`,
        description: SITE_DESCRIPTION_EN,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        inLanguage: ["bn", "en"],
        image: `${base}${SITE_OG_IMAGE.url}`,
        publisher: { "@id": `${base}/#organization` },
        offers: [
          { "@type": "Offer", name: `${freeCredits} free credits`, price: "0", priceCurrency: "BDT", url: `${base}/register` },
          ...packages.map((p) => ({
            "@type": "Offer",
            name: `${p.name} (${p.credits} credits)`,
            price: String(p.amountBdt),
            priceCurrency: "BDT",
            url: `${base}/#pricing`,
          })),
        ],
      },
      {
        "@type": "FAQPage",
        "@id": `${base}/#faq`,
        inLanguage: lang === "en" ? "en" : "bn-BD",
        mainEntity: faqItems(freeCredits, lang).map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };
}

export default async function LandingPage() {
  const [user, rawPackages, contactSetting, lang] = await Promise.all([
    getCurrentUser(),
    prisma.creditPackage.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { amountBdt: "asc" }],
      select: { id: true, name: true, nameEn: true, amountBdt: true, credits: true },
    }),
    prisma.platformBillingSetting.findUnique({
      where: { id: "default" },
      select: { supportPhone: true, whatsappNumber: true, telegramHandle: true, supportEmail: true, facebookUrl: true, youtubeUrl: true },
    }),
    getLang(),
  ]);
  const home = user ? await homePathFor(user) : null;
  const packages = localizePackages(rawPackages, lang);
  const viewer: HomeViewer | null = user
    ? {
        name: user.name,
        email: user.email,
        image: user.image,
        dashboardHref: home ?? "/dashboard",
        accountHref: home === "/dashboard" ? "/dashboard/account" : null,
      }
    : null;
  const freeCredits = env.defaultFreeCredits;

  return (
    <div lang={lang} className="relative min-h-screen overflow-x-clip bg-[#050608] font-sans text-slate-200 selection:bg-[#0A7CFF]/40 selection:text-white">
      <script
        type="application/ld+json"
        // "<" escaped so catalogue/contact text can never close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(landingJsonLd(packages, contactSetting, freeCredits, lang)).replace(/</g, "\\u003c") }}
      />
      <HomeNav viewer={viewer} lang={lang} />
      <HomeMotion lang={lang}>
        <main>
          <Hero freeCredits={freeCredits} home={home} lang={lang} />
          <Stats freeCredits={freeCredits} lang={lang} />
          <CommentsFeature lang={lang} />
          <ChatToOrder lang={lang} />
          <Features lang={lang} />
          <HandoffAndTeach lang={lang} />
          <Compare lang={lang} />
          <Pricing freeCredits={freeCredits} packages={packages} home={home} lang={lang} />
          <Setup lang={lang} />
          <Security lang={lang} />
          <Faq freeCredits={freeCredits} lang={lang} />
          <FinalCta freeCredits={freeCredits} home={home} lang={lang} />
        </main>
        <HomeFooter viewer={viewer} contact={contactSetting} lang={lang} />
      </HomeMotion>
      <BackToTop lang={lang} />
    </div>
  );
}
