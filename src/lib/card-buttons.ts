/**
 * The main button on product / service cards ("এটি নিতে চাই" / "বুক করতে চাই"), shared by Messenger,
 * Instagram, the website chat and the sandbox. "বিস্তারিত" is always shown; this one the merchant can
 * hide or rename in Settings. Pure: safe on the client.
 */

export const DEFAULT_PRODUCT_CARD_BUTTON = "এটি নিতে চাই";
export const DEFAULT_SERVICE_CARD_BUTTON = "বুক করতে চাই";
/** Messenger / Instagram cut button titles at 20 characters. */
export const CARD_BUTTON_TEXT_MAX = 20;

export interface CardButtonSettings {
  productCardButton: boolean;
  productCardButtonText: string | null;
  serviceCardButton: boolean;
  serviceCardButtonText: string | null;
}

/** The label for a card's main button, or null when the merchant turned it off. */
export function cardActionLabel(kind: "PRODUCT" | "SERVICE" | undefined, s: CardButtonSettings): string | null {
  if (kind === "SERVICE") {
    return s.serviceCardButton ? s.serviceCardButtonText?.trim() || DEFAULT_SERVICE_CARD_BUTTON : null;
  }
  return s.productCardButton ? s.productCardButtonText?.trim() || DEFAULT_PRODUCT_CARD_BUTTON : null;
}

/**
 * A stored card's label: `actionLabel` null = hidden; missing (cards saved before this setting) = default.
 */
export function storedCardLabel(kind: "PRODUCT" | "SERVICE" | undefined, actionLabel: unknown): string | null {
  if (actionLabel === null) return null;
  if (typeof actionLabel === "string" && actionLabel.trim()) return actionLabel.trim().slice(0, CARD_BUTTON_TEXT_MAX);
  return kind === "SERVICE" ? DEFAULT_SERVICE_CARD_BUTTON : DEFAULT_PRODUCT_CARD_BUTTON;
}

/** What the customer "says" when they tap the main button in the website chat / sandbox. */
export function cardActionMessage(label: string, title: string): string {
  return `${label}: ${title}`;
}
