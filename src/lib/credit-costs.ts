/**
 * What each AI action costs, in credits. Pure constants (no server imports) so the landing page,
 * dashboard texts and the billing code all read the same numbers: change them here only.
 */
export const CREDIT_COSTS = {
  TEXT: 2,
  IMAGE: 3,
  VOICE: 4,
} as const;

/** A reply that both reads an image and transcribes a voice note. */
export const IMAGE_AND_VOICE_COST = CREDIT_COSTS.VOICE + (CREDIT_COSTS.IMAGE - CREDIT_COSTS.TEXT);

export function calculateReplyCreditCost(opts: { hasImage?: boolean; hasVoice?: boolean }): number {
  return (
    CREDIT_COSTS.TEXT +
    (opts.hasImage ? CREDIT_COSTS.IMAGE - CREDIT_COSTS.TEXT : 0) +
    (opts.hasVoice ? CREDIT_COSTS.VOICE - CREDIT_COSTS.TEXT : 0)
  );
}

/**
 * Comment moderation (auto-hide / casual filter) uses a tiny AI check (~350 tokens, about a tenth of
 * a text reply). Checks are counted per workspace and billed 1 credit per this many checks.
 */
export const MODERATION_CHECKS_PER_CREDIT = 10;
