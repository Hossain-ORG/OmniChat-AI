/**
 * Who runs Aialap, as shown on the footer and legal pages. Meta Business Verification matches these
 * against the business portfolio and its bank statement, so keep them identical to both.
 * Aialap is an online-only business: this is the owner's postal address, not a shop or office.
 */
export const LEGAL_OPERATOR = {
  name: "Md. Hossain Rabbi",
  address: "H-17/1, Uttar Badda, Hazipara, Sadar, Main Road, Badda, Dhaka 1212, Bangladesh",
  addressBn: "এইচ-১৭/১, উত্তর বাড্ডা, হাজীপাড়া, সদর, মেইন রোড, বাড্ডা, ঢাকা ১২১২, বাংলাদেশ",
  /** The business's own address (forwards to the owner), used on the legal pages and footer. */
  email: "support@aialap.com",
} as const;
