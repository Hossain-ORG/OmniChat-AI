import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { authenticateWorkspaceApiKey } from "@/lib/api-keys";
import { isUniqueViolation, prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const safeImageUrlString = z
  .string()
  .trim()
  .url()
  .max(1000)
  .refine((u) => /^https?:\/\//i.test(u), "Image URL must start with http:// or https://");

const safeImageUrl = safeImageUrlString.optional().nullable();

/** Product page on the merchant's website; website chat cards open it. */
const safePageUrl = z
  .string()
  .trim()
  .url()
  .max(1000)
  .refine((u) => /^https?:\/\//i.test(u), "Product URL must start with http:// or https://")
  .optional()
  .nullable();

const safeImageEntry = z.union([
  safeImageUrlString,
  z.object({
    url: safeImageUrlString,
    variant: z.string().trim().max(80).optional(),
  }),
]);

const productItemSchema = z.object({
  externalId: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(200),
  price: z.coerce.number().int().min(0).max(10_000_000),
  stock: z.coerce.number().int().min(0).max(1_000_000).default(0),
  category: z.string().trim().max(100).optional().nullable(),
  description: z.string().trim().max(2000).optional().nullable(),
  variants: z.string().trim().max(1000).optional().nullable(),
  imageUrl: safeImageUrl,
  imageUrls: z.array(safeImageUrlString).max(10).optional().nullable(),
  images: z.array(safeImageEntry).max(10).optional().nullable(),
  productUrl: safePageUrl,
  isActive: z.boolean().default(true),
});

const serviceItemSchema = z.object({
  externalId: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(200),
  price: z.coerce.number().int().min(0).max(10_000_000),
  duration: z.string().trim().max(100).optional().nullable(),
  category: z.string().trim().max(100).optional().nullable(),
  description: z.string().trim().max(2000).optional().nullable(),
  packages: z.string().trim().max(1000).optional().nullable(),
  imageUrl: safeImageUrl,
  imageUrls: z.array(safeImageUrlString).max(10).optional().nullable(),
  images: z.array(safeImageEntry).max(10).optional().nullable(),
  productUrl: safePageUrl,
  isActive: z.boolean().default(true),
});

function resolveSyncImages(item: {
  imageUrl?: string | null;
  imageUrls?: string[] | null;
  images?: Array<string | { url: string; variant?: string }> | null;
}) {
  if (item.images === undefined && item.imageUrls === undefined && item.imageUrl === undefined) {
    return undefined;
  }

  const list: Array<{ url: string; variant?: string }> = [];
  const pushUrl = (url: string, variant?: string) => {
    const clean = url.trim();
    if (!clean || list.some((x) => x.url === clean)) return;
    list.push({ url: clean, ...(variant?.trim() ? { variant: variant.trim() } : {}) });
  };

  if (Array.isArray(item.images)) {
    for (const entry of item.images) {
      if (typeof entry === "string") pushUrl(entry);
      else pushUrl(entry.url, entry.variant);
    }
  }
  if (Array.isArray(item.imageUrls)) {
    for (const url of item.imageUrls) {
      pushUrl(url);
    }
  }
  if (typeof item.imageUrl === "string" && item.imageUrl.trim()) {
    pushUrl(item.imageUrl);
  }

  return {
    imageUrl: list[0]?.url ?? null,
    images: list,
  };
}

const syncPayloadSchema = z
  .object({
    products: z.array(productItemSchema).max(100).optional(),
    services: z.array(serviceItemSchema).max(100).optional(),
  })
  .refine((d) => (d.products?.length ?? 0) > 0 || (d.services?.length ?? 0) > 0, {
    message: "Provide at least one item in `products` or `services` (max 100 per batch).",
  });

const deletePayloadSchema = z.object({
  type: z.enum(["product", "service"]),
  externalIds: z.array(z.string().trim().min(1).max(120)).min(1).max(100),
});

/** Parallel upserts per round; kept below Prisma's default connection pool size. */
const SYNC_CONCURRENCY = 8;

/**
 * Runs jobs `size` at a time. A job that hits a unique-constraint race (another request created the
 * same externalId between our upsert's lookup and insert) is retried once, when it becomes an update.
 */
async function runInChunks(jobs: Array<() => Promise<unknown>>, size: number): Promise<void> {
  for (let i = 0; i < jobs.length; i += size) {
    await Promise.all(
      jobs.slice(i, i + size).map(async (job) => {
        try {
          await job();
        } catch (error) {
          if (!isUniqueViolation(error)) throw error;
          await job();
        }
      }),
    );
  }
}

async function authorize(req: NextRequest) {
  const auth = await authenticateWorkspaceApiKey(req.headers.get("authorization"));
  if (!auth) {
    return {
      error: NextResponse.json(
        { ok: false, error: "Invalid or missing API key. Pass Authorization: Bearer oc_live_..." },
        { status: 401 },
      ),
    };
  }
  if (auth.workspace.businessType === "CONTENT_CREATOR") {
    return {
      error: NextResponse.json(
        { ok: false, error: "Catalog sync is only available for business profiles (product/service)." },
        { status: 403 },
      ),
    };
  }
  const rl = await rateLimit(`catalog_sync:${auth.workspace.id}`, 60, 60_000);
  if (!rl.allowed) {
    return {
      error: NextResponse.json(
        { ok: false, error: "Rate limit exceeded. Try again shortly.", retryAfterSeconds: rl.retryAfterSeconds },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      ),
    };
  }
  return { workspace: auth.workspace };
}

export async function GET(req: NextRequest) {
  const gate = await authorize(req);
  if ("error" in gate) return gate.error;

  const [productsCount, servicesCount] = await Promise.all([
    prisma.product.count({ where: { workspaceId: gate.workspace.id, externalId: { not: null } } }),
    prisma.service.count({ where: { workspaceId: gate.workspace.id, externalId: { not: null } } }),
  ]);

  return NextResponse.json({
    ok: true,
    workspace: {
      id: gate.workspace.id,
      name: gate.workspace.name,
      businessType: gate.workspace.businessType,
      currency: gate.workspace.currency,
    },
    synced: {
      products: productsCount,
      services: servicesCount,
    },
  });
}

export async function POST(req: NextRequest) {
  const gate = await authorize(req);
  if ("error" in gate) return gate.error;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = syncPayloadSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { products = [], services = [] } = parsed.data;
  const { id: workspaceId, businessType } = gate.workspace;

  if (products.length > 0 && businessType === "SERVICE_BUSINESS") {
    return NextResponse.json(
      { ok: false, error: "This workspace is set to Service Business only. Switch profile to Both or Product Store to sync products." },
      { status: 400 },
    );
  }
  if (services.length > 0 && businessType === "PRODUCT_STORE") {
    return NextResponse.json(
      { ok: false, error: "This workspace is set to Product Store only. Switch profile to Both or Service Business to sync services." },
      { status: 400 },
    );
  }

  // Deduplicate within the batch by externalId (last item wins) so parallel upserts never collide.
  const uniqueProducts = Array.from(new Map(products.map((p) => [p.externalId, p])).values());
  const uniqueServices = Array.from(new Map(services.map((s) => [s.externalId, s])).values());

  // Upserts are idempotent (keyed on workspaceId + externalId), so they run without an interactive
  // transaction: inside one, Prisma runs every query on a single connection one after another, which
  // made the "parallel" chunks sequential. Here each chunk really runs concurrently across the pool,
  // and a failed request is safe to retry as-is.
  const jobs: Array<() => Promise<unknown>> = [
    ...uniqueProducts.map((p) => () => {
      const resolved = resolveSyncImages(p);
      return prisma.product.upsert({
        where: { workspaceId_externalId: { workspaceId, externalId: p.externalId } },
        create: {
          workspaceId,
          externalId: p.externalId,
          title: p.title,
          price: p.price,
          stock: p.stock,
          category: p.category ?? null,
          description: p.description ?? null,
          variants: p.variants ?? null,
          imageUrl: resolved?.imageUrl ?? null,
          ...(resolved && resolved.images.length > 0 ? { images: resolved.images } : {}),
          productUrl: p.productUrl ?? null,
          isActive: p.isActive,
        },
        update: {
          title: p.title,
          price: p.price,
          stock: p.stock,
          ...(p.category !== undefined ? { category: p.category } : {}),
          ...(p.description !== undefined ? { description: p.description } : {}),
          ...(p.variants !== undefined ? { variants: p.variants } : {}),
          ...(resolved !== undefined ? { imageUrl: resolved.imageUrl, images: resolved.images } : {}),
          ...(p.productUrl !== undefined ? { productUrl: p.productUrl } : {}),
          isActive: p.isActive,
        },
      });
    }),
    ...uniqueServices.map((s) => () => {
      const resolved = resolveSyncImages(s);
      return prisma.service.upsert({
        where: { workspaceId_externalId: { workspaceId, externalId: s.externalId } },
        create: {
          workspaceId,
          externalId: s.externalId,
          title: s.title,
          price: s.price,
          duration: s.duration ?? null,
          category: s.category ?? null,
          description: s.description ?? null,
          packages: s.packages ?? null,
          imageUrl: resolved?.imageUrl ?? null,
          ...(resolved && resolved.images.length > 0 ? { images: resolved.images } : {}),
          productUrl: s.productUrl ?? null,
          isActive: s.isActive,
        },
        update: {
          title: s.title,
          price: s.price,
          ...(s.duration !== undefined ? { duration: s.duration } : {}),
          ...(s.category !== undefined ? { category: s.category } : {}),
          ...(s.description !== undefined ? { description: s.description } : {}),
          ...(s.packages !== undefined ? { packages: s.packages } : {}),
          ...(resolved !== undefined ? { imageUrl: resolved.imageUrl, images: resolved.images } : {}),
          ...(s.productUrl !== undefined ? { productUrl: s.productUrl } : {}),
          isActive: s.isActive,
        },
      });
    }),
  ];

  try {
    await runInChunks(jobs, SYNC_CONCURRENCY);
  } catch (error) {
    console.error("[catalog-sync] upsert failed:", error);
    return NextResponse.json(
      { ok: false, error: "Sync failed part-way. The request is idempotent — retry the same batch." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    synced: {
      products: uniqueProducts.length,
      services: uniqueServices.length,
    },
  });
}

export async function DELETE(req: NextRequest) {
  const gate = await authorize(req);
  if ("error" in gate) return gate.error;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = deletePayloadSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { type, externalIds } = parsed.data;
  const workspaceId = gate.workspace.id;

  const result =
    type === "product"
      ? await prisma.product.deleteMany({ where: { workspaceId, externalId: { in: externalIds } } })
      : await prisma.service.deleteMany({ where: { workspaceId, externalId: { in: externalIds } } });

  return NextResponse.json({
    ok: true,
    deleted: result.count,
  });
}
