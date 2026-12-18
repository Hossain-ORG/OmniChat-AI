/**
 * Comment categories used by the comment settings:
 *   NORMAL  – a question, order interest, or anything worth a real answer
 *   CASUAL  – praise / reactions with nothing to answer ("nice", "wow", emojis)
 *   ABUSIVE – insults, vulgar words, or calling the page fake / fraud / scam
 *   SPAM    – ads or links from other sellers, money-making schemes, tag-only comments
 */
export type CommentCategory = "NORMAL" | "CASUAL" | "ABUSIVE" | "SPAM";

export const COMMENT_CATEGORIES: readonly CommentCategory[] = ["NORMAL", "CASUAL", "ABUSIVE", "SPAM"];

/** Single words (lower-case, Latin or Bangla) that on their own make a comment casual. */
const CASUAL_WORDS = new Set([
  "nice", "nc", "wow", "woww", "wowww", "good", "gd", "great", "awesome", "amazing", "super", "superb", "beautiful",
  "cute", "cool", "love", "lovely", "perfect", "excellent", "best", "fantastic", "osthir", "osadharon", "darun",
  "sundor", "sundar", "joss", "jos", "valo", "vlo", "bah", "wah", "thanks", "thank", "you", "thx", "ty", "tnx",
  "mashallah", "mashaallah", "masha", "allah", "alhamdulillah", "subhanallah", "ok", "okay", "hmm", "first", "very",
  "so", "too", "product", "page", "item", "dress", "collection",
  "সুন্দর", "দারুণ", "দারুন", "অসাধারণ", "অসাধারন", "চমৎকার", "জোস", "ভালো", "ভাল", "অস্থির", "ধন্যবাদ", "মাশাআল্লাহ",
  "মাশাল্লাহ", "আলহামদুলিল্লাহ", "সুবহানাল্লাহ", "খুব", "অনেক", "ওয়াও", "নাইস", "লাভ", "ওকে",
]);

/** Words that turn any comment into a real question, so it is never treated as casual. */
const QUESTION_HINTS =
  /\?|price|dam|daam|koto|kot|details?|info|inbox|ib|order|available|stock|size|color|colour|delivery|cod|kivabe|kibhabe|kothay|ase|ache|chai|lagbe|দাম|কত|বিস্তারিত|ইনবক্স|অর্ডার|আছে|লাগবে|চাই|সাইজ|কালার|ডেলিভারি|কিভাবে|কোথায়/i;

/**
 * Calling the page / product fake, fraud or a scam, in English, Banglish or Bangla. Matched as whole
 * words (a letter or vowel sign on either side breaks the match), so "fakeer" or "চোরাই" don't count.
 */
const FRAUD_WORDS = [
  "fake", "faker", "faek", "fraud", "froud", "frod", "frauder", "scam", "scammer", "scammers", "cheat", "cheater",
  "cheaters", "chiter", "citer", "chitar", "batpar", "batpaar", "batper", "baatpar", "bitpar", "protarok", "protarak",
  "prtarok", "protaron", "protarona", "bhua", "bhuya", "bhuwa", "bhuyaa", "vua", "vuya", "vuwa", "vhua", "vuaa",
  "dhokabaj", "dhokabaz", "dhoka", "chor", "chorer", "batparer",
  "ফেক", "ফ্রড", "স্ক্যাম", "স্ক্যামার", "চিটার", "বাটপার", "বাটপার", "বাটপারি", "বাটপারি", "প্রতারক", "প্রতারণা",
  "প্রতারনা", "ভুয়া", "ভুয়া", "ভূয়া", "ভূয়া", "ভুয়া", "ধোঁকা", "ধোকা", "ধোকাবাজ", "ধোঁকাবাজ", "চোর",
];
const FRAUD_PATTERN = new RegExp(
  `(?<![\\p{L}\\p{M}\\p{N}])(?:${FRAUD_WORDS.map((w) => w.normalize("NFC")).join("|")})(?![\\p{L}\\p{M}\\p{N}])`,
  "iu",
);
/** "Is it original or fake?" is a buyer's question, not an accusation: the AI decides those. */
const AUTHENTICITY_QUESTION = /original|orginal|orignal|asol|ashol|genuine|authentic|আসল|অরিজিনাল|অরজিনাল|জেনুইন/i;

/** True when the comment calls the page or product fake / fraud (and is not asking "original or fake?"). */
export function isFraudClaim(text: string): boolean {
  const t = text.normalize("NFC");
  return FRAUD_PATTERN.test(t) && !AUTHENTICITY_QUESTION.test(t);
}

/**
 * Cheap local classification that needs no AI call. Returns null when it cannot tell, and then the
 * caller asks the AI. Says ABUSIVE for fake / fraud claims, and CASUAL only for comments made purely
 * of emojis or a few praise words.
 */
export function quickCommentCategory(text: string): CommentCategory | null {
  const t = text.trim();
  if (!t) return "CASUAL";
  if (isFraudClaim(t)) return "ABUSIVE";
  if (QUESTION_HINTS.test(t)) return null;
  // Only emojis, punctuation and spaces.
  if (!/[\p{L}\p{N}]/u.test(t)) return "CASUAL";
  const words = t
    .toLowerCase()
    .replace(/[\p{P}\p{S}\p{Extended_Pictographic}]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "CASUAL";
  if (words.length <= 4 && words.every((w) => CASUAL_WORDS.has(w))) return "CASUAL";
  return null;
}

export function shouldAutoHide(category: CommentCategory | null): category is "ABUSIVE" | "SPAM" {
  return category === "ABUSIVE" || category === "SPAM";
}

export function hiddenReasonLabel(reason: string | null | undefined, bn: boolean): string {
  if (reason === "SPAM") return bn ? "স্প্যাম / বিজ্ঞাপন" : "Spam / ad";
  if (reason === "ABUSIVE") return bn ? "খারাপ ভাষা / ভুয়া অভিযোগ" : "Abusive / fraud claim";
  return bn ? "আপনি হাইড করেছেন" : "Hidden by you";
}
