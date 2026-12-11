/**
 * Extracts normalized match keys from any Facebook/Instagram post URL or raw post ID
 * so a product's linkedPostUrls can reliably match incoming comment webhooks.
 */
export function extractPostMatchKeys(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const keys = new Set<string>();
  const lower = trimmed.toLowerCase();
  keys.add(lower);

  // If `{pageId}_{postId}` format, add the trailing postId too
  const underscoreMatch = /^(\d+)_(\d+)$/.exec(trimmed);
  if (underscoreMatch) {
    keys.add(underscoreMatch[1]);
    keys.add(underscoreMatch[2]);
  }

  try {
    const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    const cleanPath = url.pathname.replace(/\/+$/, "").toLowerCase();
    const hostPath = `${url.hostname.replace(/^www\./, "").toLowerCase()}${cleanPath}`;
    keys.add(hostPath);
    if (cleanPath) keys.add(cleanPath);

    for (const paramName of ["story_fbid", "fbid", "v"]) {
      const val = url.searchParams.get(paramName)?.trim().toLowerCase();
      if (val) keys.add(val);
    }

    // Extract common FB/IG path identifiers: /posts/<id>, /reel/<id>, /videos/<id>, /p/<shortcode>
    const segs = cleanPath.split("/").filter(Boolean);
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      const next = segs[i + 1];
      if ((seg === "posts" || seg === "reel" || seg === "reels" || seg === "videos" || seg === "p" || seg === "tv") && next) {
        keys.add(next);
        keys.add(`${seg}/${next}`);
      }
    }
  } catch {
    // Not a URL; raw token is already in `keys`
  }

  return Array.from(keys);
}

export function findLinkedProductForPost<T extends { linkedPostUrls?: string[] | null }>(
  products: T[],
  target: { postId?: string | null; permalink?: string | null },
): T | null {
  const targetKeys = new Set<string>();
  if (target.postId) {
    for (const k of extractPostMatchKeys(target.postId)) targetKeys.add(k);
  }
  if (target.permalink) {
    for (const k of extractPostMatchKeys(target.permalink)) targetKeys.add(k);
  }
  if (targetKeys.size === 0) return null;

  for (const product of products) {
    const urls = product.linkedPostUrls ?? [];
    for (const url of urls) {
      const keys = extractPostMatchKeys(url);
      if (keys.some((k) => targetKeys.has(k))) {
        return product;
      }
    }
  }
  return null;
}
