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
 * Cheap local classification that needs no AI call. Returns null when it cannot tell, and then the
 * caller asks the AI. Only says CASUAL for comments made purely of emojis or a few praise words.
 */
export function quickCommentCategory(text: string): CommentCategory | null {
  const t = text.trim();
  if (!t) return "CASUAL";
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
