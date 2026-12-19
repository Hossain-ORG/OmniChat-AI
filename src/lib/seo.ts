/** Shared SEO text for the public site (root layout, landing page, manifest, JSON-LD). */

export const SITE_NAME = "Aialap";

export const SITE_TITLE = "Aialap: Messenger, Instagram আর কমেন্টে AI সেলস এজেন্ট";
/** Tab title for visitors who chose English (search engines get the Bangla title). */
export const SITE_TITLE_EN = "Aialap: AI sales agent for Messenger, Instagram and comments";

export const SITE_DESCRIPTION =
  "Messenger ও Instagram ইনবক্সে বাংলা, Banglish বা English-এ উত্তর দেয়, পোস্টের কমেন্টে নাম ধরে রিপ্লাই করে, তারপর চ্যাটেই অর্ডার কনফার্ম করে। মাসিক ফি নেই, খরচ শুধু পাঠানো উত্তরে।";

/** English one-liner for places that want plain English (manifest, schema.org). */
export const SITE_DESCRIPTION_EN =
  "AI sales assistant that replies to customers in Bangla, Banglish and English on Messenger, Instagram, post comments and your website, then confirms orders and bookings inside the chat.";

export const SITE_KEYWORDS = [
  "AI chatbot Bangladesh",
  "Facebook page auto reply",
  "Messenger chatbot",
  "Instagram auto reply",
  "comment auto reply",
  "F-commerce chatbot",
  "Bangla chatbot",
  "Banglish AI",
  "AI sales assistant",
  "অটো রিপ্লাই",
  "ফেসবুক পেজ অটো রিপ্লাই",
  "মেসেঞ্জার চ্যাটবট",
  "বাংলা এআই চ্যাটবট",
  "অনলাইন বিজনেস অর্ডার অটোমেশন",
];

/**
 * Base Open Graph fields. Next.js replaces (not merges) openGraph per page,
 * so a page that sets its own openGraph must spread this in.
 */
export const SITE_OPEN_GRAPH = {
  type: "website" as const,
  siteName: SITE_NAME,
  locale: "bn_BD",
  alternateLocale: ["en_US"],
};

/** Served from /public; 1200×630 for Facebook, LinkedIn, X and WhatsApp previews. */
export const SITE_OG_IMAGE = {
  url: "/og-image.jpg",
  width: 1200,
  height: 630,
  alt: "Aialap — Smart AI. Stronger Business.",
};
