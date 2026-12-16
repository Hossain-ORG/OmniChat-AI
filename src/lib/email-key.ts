/**
 * The key one welcome bonus is tied to. Addresses that reach the same inbox get the same key:
 * lower-case, "+tag" removed, and for Gmail the dots removed (googlemail.com = gmail.com).
 * Keep in step with the backfill in prisma/migrations/20261216100000_account_lifecycle.
 */
export function emailKey(email: string): string {
  const lower = email.trim().toLowerCase();
  const at = lower.lastIndexOf("@");
  if (at <= 0) return lower;
  let local = lower.slice(0, at);
  let domain = lower.slice(at + 1);
  local = local.replace(/\+.*$/, "");
  if (domain === "gmail.com" || domain === "googlemail.com") {
    local = local.replace(/\./g, "");
    domain = "gmail.com";
  }
  return `${local}@${domain}`;
}
