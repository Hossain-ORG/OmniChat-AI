export interface ProductImageItem {
  url: string;
  variant?: string;
  stock?: number;
}

export interface VariantStockItem {
  variant: string;
  stock: number;
}

export function parseProductImages(product?: {
  imageUrl?: string | null;
  images?: unknown;
} | null): ProductImageItem[] {
  if (!product) return [];
  const raw = product.images;
  const list: ProductImageItem[] = [];

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (item && typeof item === "object" && "url" in item && typeof (item as { url?: unknown }).url === "string") {
        const url = (item as { url: string }).url.trim();
        if (!url) continue;
        const variant =
          "variant" in item && typeof (item as { variant?: unknown }).variant === "string"
            ? (item as { variant: string }).variant.trim() || undefined
            : undefined;
        const stock =
          "stock" in item && typeof (item as { stock?: unknown }).stock === "number" && Number.isFinite((item as { stock: number }).stock)
            ? Math.max(0, Math.floor((item as { stock: number }).stock))
            : undefined;
        if (!list.some((x) => x.url === url)) {
          list.push({ url, ...(variant ? { variant } : {}), ...(stock !== undefined ? { stock } : {}) });
        }
      }
    }
  }

  if (list.length === 0 && product.imageUrl?.trim()) {
    list.push({ url: product.imageUrl.trim() });
  }

  return list;
}

export function parseVariantStocks(raw: unknown): VariantStockItem[] {
  if (!Array.isArray(raw)) return [];
  const list: VariantStockItem[] = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === "object" &&
      "variant" in item &&
      typeof (item as { variant?: unknown }).variant === "string" &&
      "stock" in item &&
      typeof (item as { stock?: unknown }).stock === "number"
    ) {
      const variant = (item as { variant: string }).variant.trim();
      const stock = Math.max(0, Math.floor((item as { stock: number }).stock));
      if (variant) {
        list.push({ variant, stock });
      }
    }
  }
  return list;
}

export function extractVariantSuggestions(variantsRaw?: string | null): string[] {
  const raw = (variantsRaw ?? "").trim();
  if (!raw) return [];
  const suggestions = new Set<string>();
  const segments = raw.split("|").map((s) => s.trim()).filter(Boolean);
  for (const seg of segments) {
    const colonIdx = seg.indexOf(":");
    const valuesPart = colonIdx >= 0 ? seg.slice(colonIdx + 1) : seg;
    for (const val of valuesPart.split(",").map((v) => v.trim()).filter(Boolean)) {
      suggestions.add(val);
    }
  }
  return Array.from(suggestions);
}

export function findVariantImageUrls(
  product: { imageUrl?: string | null; images?: unknown },
  variantQuery?: string | null,
): string[] {
  const imgs = parseProductImages(product);
  if (imgs.length === 0) return [];

  const q = variantQuery?.trim().toLowerCase();
  if (q) {
    const matched = imgs.filter(
      (img) => img.variant && (img.variant.toLowerCase().includes(q) || q.includes(img.variant.toLowerCase())),
    );
    if (matched.length > 0) {
      return matched.map((m) => m.url).filter((u) => /^https?:\/\//i.test(u));
    }
  }

  return imgs.map((m) => m.url).filter((u) => /^https?:\/\//i.test(u));
}
