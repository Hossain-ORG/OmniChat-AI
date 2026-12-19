/**
 * Who runs Aialap, as shown on the footer and legal pages. Meta Business Verification matches these
 * against the TIN certificate and the business portfolio, so keep them identical to both.
 * Aialap is an online-only business: this is the registered (postal) address, not a shop or office.
 */
export const LEGAL_OPERATOR = {
  name: "Md. Hossain Rabbi",
  address: "Sardar Para, Shalgaria, Pabna Sadar, Pabna 6600, Bangladesh",
  addressBn: "সরদার পাড়া, শালগাড়িয়া, পাবনা সদর, পাবনা ৬৬০০, বাংলাদেশ",
  /** The business's own address (forwards to the owner), used on the legal pages and footer. */
  email: "support@aialap.com",
} as const;
