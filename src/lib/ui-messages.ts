/**
 * One place that puts user-facing messages into the reader's language.
 *
 * Some messages are written in only one language (zod validation messages, a few server actions,
 * upload/order errors thrown deep in lib code). Every toast and every form-field error passes through
 * `localizeMessage`, so a message added here is fixed everywhere at once. Messages already written in
 * the right language, or not listed here, are returned unchanged.
 *
 * Safe to import from client and server code (no Node or Next.js APIs).
 */
import { localDigits, type Lang } from "@/lib/i18n";

/** Exact English ↔ Bangla pairs. */
const PAIRS: ReadonlyArray<readonly [en: string, bn: string]> = [
  // Generic
  ["Please fix the highlighted fields.", "অনুগ্রহ করে লাল চিহ্নিত ঘরগুলো ঠিক করুন।"],
  ["Done", "সম্পন্ন হয়েছে"],
  ["Saved", "সংরক্ষণ করা হয়েছে"],
  ["Unauthorized", "আবার লগইন করুন"],
  ["No active workspace", "কোনো সক্রিয় ওয়ার্কস্পেস নেই"],
  ["No workspace", "কোনো ওয়ার্কস্পেস নেই"],
  ["Invalid id", "আইডি সঠিক নয়"],
  ["Enter a valid date", "সঠিক তারিখ দিন"],
  ["Enter a valid email", "সঠিক ইমেইল দিন"],
  ["Enter a valid email address", "সঠিক ইমেইল ঠিকানা দিন"],
  ["Email is required", "ইমেইল দিন"],
  ["Enter a valid http(s) URL", "সঠিক http(s) লিংক দিন"],
  ["Enter a valid http(s) image URL", "সঠিক http(s) ছবির লিংক দিন"],
  ["Enter a valid Bangladeshi phone number", "সঠিক বাংলাদেশি ফোন নম্বর দিন"],
  [
    "Enter a valid Bangladeshi mobile number (e.g. 017XXXXXXXX or +88017XXXXXXXX)",
    "সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন 017XXXXXXXX বা +88017XXXXXXXX)",
  ],
  [
    "Enter a valid Bangladeshi mobile number (01XXXXXXXXX or +8801XXXXXXXXX).",
    "সঠিক বাংলাদেশি মোবাইল নম্বর দিন (01XXXXXXXXX বা +8801XXXXXXXXX)।",
  ],
  ["Phone number is required", "ফোন নম্বর দিন"],
  ["Must be a whole number", "পূর্ণ সংখ্যা দিন"],

  // Account / auth
  ["Password is required", "পাসওয়ার্ড দিন"],
  ["Password must contain a letter", "পাসওয়ার্ডে অন্তত একটি অক্ষর থাকতে হবে"],
  ["Password must contain a number", "পাসওয়ার্ডে অন্তত একটি সংখ্যা থাকতে হবে"],
  ["Passwords do not match", "দুটি পাসওয়ার্ড মেলেনি"],
  ["Confirm your email before logging in. Check your inbox and Spam folder.", "লগইন করার আগে ইমেইল কনফার্ম করুন। ইনবক্স আর Spam ফোল্ডার চেক করুন।"],
  ["This email is already registered.", "এই ইমেইলটি আগেই রেজিস্টার করা হয়েছে।"],
  ["Email sent. Check your inbox and Spam folder.", "ইমেইল পাঠানো হয়েছে। ইনবক্স আর Spam ফোল্ডার চেক করুন।"],
  ["Could not send the email. Please try again in a while.", "ইমেইল পাঠানো যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।"],
  ["Too many attempts. Please try again in a while.", "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।"],
  ["This reset link has expired or was already used. Request a new one.", "রিসেট লিংকটির মেয়াদ শেষ বা আগেই ব্যবহার হয়েছে। নতুন লিংক নিন।"],
  ["This reset link was already used. Request a new one.", "রিসেট লিংকটি আগেই ব্যবহার হয়েছে। নতুন লিংক নিন।"],
  ["Password changed. Log in with your new password.", "পাসওয়ার্ড বদলানো হয়েছে। নতুন পাসওয়ার্ড দিয়ে লগইন করুন।"],
  ["Confirmation email sent again. Check your inbox and Spam folder.", "কনফার্মেশন ইমেইল আবার পাঠানো হয়েছে। ইনবক্স আর Spam ফোল্ডার চেক করুন।"],
  ["This confirmation link is not valid.", "কনফার্মেশন লিংকটি সঠিক নয়।"],
  ["This link has expired or was already used. Request a new one.", "লিংকটির মেয়াদ শেষ বা আগেই ব্যবহার হয়েছে। নতুন লিংক নিন।"],
  ["This link was already used.", "লিংকটি আগেই ব্যবহার হয়েছে।"],
  ["Email confirmed. Welcome! 🎉", "ইমেইল কনফার্ম হয়েছে, স্বাগতম! 🎉"],
  ["Email confirmed", "ইমেইল কনফার্ম হয়েছে"],
  ["Email sent again", "ইমেইল আবার পাঠানো হয়েছে"],

  // Admin
  ["A reason is required when suspending a workspace", "ওয়ার্কস্পেস সাসপেন্ড করতে একটি কারণ লিখুন"],
  ["Give a short reason for the audit log", "অডিট লগের জন্য ছোট একটি কারণ লিখুন"],
  ["Rejection reason is required (min 3 characters)", "বাতিলের কারণ লিখুন (কমপক্ষে ৩ অক্ষর)"],
  ["Credits must be at least 1", "ক্রেডিট কমপক্ষে ১ হতে হবে"],
  ["Credits too high", "ক্রেডিট অনেক বেশি"],
  ["Select a package", "একটি প্যাকেজ বেছে নিন"],
  ["Enter a valid Transaction ID (TrxID)", "সঠিক Transaction ID (TrxID) দিন"],
  ["Transaction ID max 40 characters", "Transaction ID সর্বোচ্চ ৪০ অক্ষর"],
  ["Enter a valid USD amount (e.g. 10 or 300)", "সঠিক USD পরিমাণ দিন (যেমন 10 বা 300)"],
  ["Percentage can't be more than 100", "শতাংশ ১০০-এর বেশি হতে পারবে না"],

  // Products / orders / services
  ["Add at least one valid product row", "অন্তত একটি সঠিক পণ্যের সারি দিন"],
  ["Maximum 200 products per import", "একবারে সর্বোচ্চ ২০০টি পণ্য ইমপোর্ট করা যাবে"],
  ["Maximum 30 variant stock entries", "সর্বোচ্চ ৩০টি ভ্যারিয়েন্ট স্টক দেওয়া যাবে"],
  ["Price is too high", "দাম অনেক বেশি"],
  ["Price must be at least 1 BDT", "দাম কমপক্ষে ১ টাকা হতে হবে"],
  ["Quantity cannot exceed 100", "পরিমাণ ১০০-এর বেশি হতে পারবে না"],
  ["Quantity must be a number", "পরিমাণ একটি সংখ্যা হতে হবে"],
  ["Quantity must be at least 1", "পরিমাণ কমপক্ষে ১ হতে হবে"],
  ["Select at least one product", "অন্তত একটি পণ্য বেছে নিন"],
  ["Variant name is required", "ভ্যারিয়েন্টের নাম দিন"],
  ["Variant name too long", "ভ্যারিয়েন্টের নাম অনেক লম্বা"],
  ["Variant tag too long", "ভ্যারিয়েন্ট ট্যাগ অনেক লম্বা"],
  ["Label too long", "লেবেল অনেক লম্বা"],
  ["Amount must be a number", "পরিমাণ একটি সংখ্যা হতে হবে"],
  ["Amount must be a whole number", "পরিমাণ পূর্ণ সংখ্যা হতে হবে"],
  ["Amount must be at least 1", "পরিমাণ কমপক্ষে ১ হতে হবে"],
  ["Order not found", "অর্ডার পাওয়া যায়নি"],
  ["Selected product was not found.", "বেছে নেওয়া পণ্যটি পাওয়া যায়নি।"],

  // Settings / channels
  ["Choose Messenger or Instagram", "Messenger বা Instagram বেছে নিন"],
  ["Choose a greeting tone", "সম্বোধনের ধরন বেছে নিন"],
  ["Choose a reply language", "উত্তরের ভাষা বেছে নিন"],
  ["Choose your business type", "আপনার ব্যবসার ধরন বেছে নিন"],
  ["Delivery timeline is required", "ডেলিভারির সময় লিখুন"],
  ["Delivery timeline is too long", "ডেলিভারির সময় অনেক লম্বা"],
  ["Must be the numeric Page ID / Instagram account ID (digits only)", "শুধু সংখ্যায় Page ID / Instagram অ্যাকাউন্ট ID দিন"],
  ["Paste the full Page / Instagram access token", "পুরো Page / Instagram অ্যাক্সেস টোকেন পেস্ট করুন"],
  ["Token is too long", "টোকেন অনেক লম্বা"],
  ["Token must not contain spaces", "টোকেনে কোনো স্পেস থাকা যাবে না"],
  ["Invalid workspace public key", "ওয়ার্কস্পেসের পাবলিক key সঠিক নয়"],

  // Inbox / comments / messages
  ["Message is empty", "মেসেজ খালি"],
  ["Message is too long", "মেসেজ অনেক লম্বা"],
  ["Message is too long (max 2000 characters)", "মেসেজ অনেক লম্বা (সর্বোচ্চ ২০০০ অক্ষর)"],
  ["Write a message, attach an image, or record a voice note", "মেসেজ লিখুন, ছবি দিন বা ভয়েস রেকর্ড করুন"],
  ["Write a public reply or an inbox message", "পাবলিক রিপ্লাই বা ইনবক্স মেসেজ লিখুন"],
  ["Write a public reply or inbox message first", "আগে পাবলিক রিপ্লাই বা ইনবক্স মেসেজ লিখুন"],
  ["This comment already has a reply", "এই কমেন্টে আগেই উত্তর দেওয়া হয়েছে"],
  ["Comment not found", "কমেন্ট পাওয়া যায়নি"],
  ["Manual comment replies are only supported for Facebook and Instagram", "নিজে কমেন্টের উত্তর শুধু Facebook আর Instagram-এ দেওয়া যায়"],
  ["Channel has no Page access token", "চ্যানেলের Page অ্যাক্সেস টোকেন নেই"],
  ["Conversation not found", "কনভারসেশন পাওয়া যায়নি"],

  // Uploads
  ["PDF / Document must be 5 MB or less", "PDF / ডকুমেন্ট সর্বোচ্চ ৫ MB হতে পারবে"],
  ["Please upload a PDF or document file (not an image)", "PDF বা ডকুমেন্ট ফাইল দিন (ছবি নয়)"],
  ["File must be under 10 MB", "ফাইল ১০ MB-এর কম হতে হবে"],
  ["Only audio files are supported", "শুধু অডিও ফাইল দেওয়া যাবে"],
  ["Only image files are supported", "শুধু ছবি দেওয়া যাবে"],
  ["Missing image file", "কোনো ছবি পাওয়া যায়নি"],
  ["Invalid multipart form data", "আপলোড করা ডেটা সঠিক নয়"],
  ["Invalid upload kind", "এই ধরনের আপলোড সাপোর্ট করে না"],
];

/** Field names used inside the patterns below ("<Field> is too long", ...). */
const FIELDS: ReadonlyArray<readonly [en: string, bn: string]> = [
  ["This field", "এই ঘর"],
  ["Name", "নাম"],
  ["Business name", "ব্যবসার নাম"],
  ["Customer name", "কাস্টমারের নাম"],
  ["Display name", "দেখানোর নাম"],
  ["Package name", "প্যাকেজের নাম"],
  ["Delivery address", "ডেলিভারি ঠিকানা"],
  ["Description", "বিবরণ"],
  ["Title", "শিরোনাম"],
  ["Password", "পাসওয়ার্ড"],
  ["Reason", "কারণ"],
  ["Amount", "পরিমাণ"],
  ["Delivery charge", "ডেলিভারি চার্জ"],
  ["Delivery discount", "ডেলিভারি ছাড়"],
  ["Offer title", "অফারের শিরোনাম"],
  ["Payment policy", "পেমেন্ট পলিসি"],
  ["Return policy", "রিটার্ন পলিসি"],
  ["Fallback message", "বিকল্প মেসেজ"],
  ["Reply template", "রিপ্লাই টেমপ্লেট"],
  ["Support phone", "সাপোর্ট ফোন"],
  ["Service area", "সার্ভিস এলাকা"],
  ["Service hours", "সার্ভিসের সময়"],
  ["Service mode", "সার্ভিসের ধরন"],
  ["Logo URL", "লোগোর লিংক"],
  ["Image URL", "ছবির লিংক"],
  ["Product page URL", "পণ্যের পেজের লিংক"],
  ["Profile image URL", "প্রোফাইল ছবির লিংক"],
  ["Attachment URL", "সংযুক্তির লিংক"],
  ["Attachment name", "সংযুক্তির নাম"],
];

const EN_TO_BN = new Map(PAIRS.map(([en, bn]) => [norm(en), bn]));
const BN_TO_EN = new Map(PAIRS.map(([en, bn]) => [norm(bn), en]));
const FIELD_BN = new Map(FIELDS.map(([en, bn]) => [en.toLowerCase(), bn]));

function norm(s: string): string {
  return s.trim().replace(/\s+/g, " ");
}

const fieldBn = (en: string) => FIELD_BN.get(en.trim().toLowerCase()) ?? en;

/** English messages built from a field name and/or number → Bangla. */
const EN_PATTERNS: ReadonlyArray<[RegExp, (m: RegExpMatchArray) => string]> = [
  [/^Max (\d+) characters$/, (m) => `সর্বোচ্চ ${localDigits(m[1], "bn")} অক্ষর`],
  [/^(.+) must be at least (\d+) characters?$/, (m) => `${fieldBn(m[1])} কমপক্ষে ${localDigits(m[2], "bn")} অক্ষরের হতে হবে`],
  [/^(.+) must be at most (\d+) characters?$/, (m) => `${fieldBn(m[1])} সর্বোচ্চ ${localDigits(m[2], "bn")} অক্ষরের হতে পারবে`],
  [/^(.+) is too long$/, (m) => `${fieldBn(m[1])} অনেক লম্বা`],
  [/^(.+) is too large$/, (m) => `${fieldBn(m[1])} অনেক বেশি`],
  [/^(.+) is required$/, (m) => `${fieldBn(m[1])} দিতে হবে`],
  [/^(.+) must be a number$/, (m) => `${fieldBn(m[1])} একটি সংখ্যা হতে হবে`],
  [/^(.+) must be a whole number$/, (m) => `${fieldBn(m[1])} পূর্ণ সংখ্যা হতে হবে`],
  [/^(.+) cannot be negative$/, (m) => `${fieldBn(m[1])} ঋণাত্মক হতে পারবে না`],
  [/^Not enough stock to re-open order \((.+)\)$/, (m) => `অর্ডারটি আবার চালু করার মতো স্টক নেই (${m[1]})`],
  [/^"(.+)" does not have enough stock\.$/, (m) => `"${m[1]}"-এর যথেষ্ট স্টক নেই।`],
];

const toAsciiDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));

/** Bangla messages with a number inside → English. */
const BN_PATTERNS: ReadonlyArray<[RegExp, (m: RegExpMatchArray) => string]> = [
  [/^অনেকবার চেষ্টা করা হয়েছে। (\S+) মিনিট পর আবার চেষ্টা করুন।$/, (m) => `Too many attempts. Please try again in ${toAsciiDigits(m[1])} minutes.`],
  [
    /^এই নেটওয়ার্ক থেকে অনেকগুলো অ্যাকাউন্ট খোলা হয়েছে। (\S+) মিনিট পর আবার চেষ্টা করুন।$/,
    (m) => `Too many accounts were created from this network. Please try again in ${toAsciiDigits(m[1])} minutes.`,
  ],
];

const BANGLA_CHARS = /[ঀ-৿]/;

/** Returns `text` in `lang` when it is a known one-language message; otherwise `text` unchanged. */
export function localizeMessage(text: string, lang: Lang): string;
export function localizeMessage(text: string | null | undefined, lang: Lang): string | null | undefined;
export function localizeMessage(text: string | null | undefined, lang: Lang): string | null | undefined {
  if (!text) return text;
  const key = norm(text);
  const isBangla = BANGLA_CHARS.test(key);
  if (lang === "bn") {
    if (isBangla) return text;
    const exact = EN_TO_BN.get(key);
    if (exact) return exact;
    for (const [re, to] of EN_PATTERNS) {
      const m = key.match(re);
      if (m) return to(m);
    }
    return text;
  }
  if (!isBangla) return text;
  const exact = BN_TO_EN.get(key);
  if (exact) return exact;
  for (const [re, to] of BN_PATTERNS) {
    const m = key.match(re);
    if (m) return to(m);
  }
  return text;
}
