import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { authenticateWorkspaceApiKey } from "@/lib/api-keys";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const safeImageUrl = z
  .string()
  .trim()
  .url()
  .max(1000)
  .refine((u) => /^https?:\/\//i.test(u), "Image URL must start with http:// or https://")
  .optional()
  .nullable();

const productItemSchema = z.object({
  externalId: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(200),
  price: z.coerce.number().int().min(0).max(10_000_000),
  stock: z.coerce.number().int().min(0).max(1_000_000).default(0),
  category: z.string().trim().max(100).optional().nullable(),
  description: z.string().trim().max(2000).optional().nullable(),
  variants: z.string().trim().max(1000).optional().nullable(),
  imageUrl: safeImageUrl,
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
  isActive: z.boolean().default(true),
});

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
  const rl = rateLimit(`catalog_sync:${auth.workspace.id}`, 60, 60_000);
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

  await prisma.$transaction(async (tx) => {
    for (const p of products) {
      const images = p.imageUrl ? [{ url: p.imageUrl }] : undefined;
      await tx.product.upsert({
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
          imageUrl: p.imageUrl ?? null,
          ...(images ? { images } : {}),
          isActive: p.isActive,
        },
        update: {
          title: p.title,
          price: p.price,
          stock: p.stock,
          ...(p.category !== undefined ? { category: p.category } : {}),
          ...(p.description !== undefined ? { description: p.description } : {}),
          ...(p.variants !== undefined ? { variants: p.variants } : {}),
          ...(p.imageUrl !== undefined ? { imageUrl: p.imageUrl, images: p.imageUrl ? [{ url: p.imageUrl }] : [] } : {}),
          isActive: p.isActive,
        },
      });
    }

    for (const s of services) {
      const images = s.imageUrl ? [{ url: s.imageUrl }] : undefined;
      await tx.service.upsert({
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
          imageUrl: s.imageUrl ?? null,
          ...(images ? { images } : {}),
          isActive: s.isActive,
        },
        update: {
          title: s.title,
          price: s.price,
          ...(s.duration !== undefined ? { duration: s.duration } : {}),
          ...(s.category !== undefined ? { category: s.category } : {}),
          ...(s.description !== undefined ? { description: s.description } : {}),
          ...(s.packages !== undefined ? { packages: s.packages } : {}),
          ...(s.imageUrl !== undefined ? { imageUrl: s.imageUrl, images: s.imageUrl ? [{ url: s.imageUrl }] : [] } : {}),
          isActive: s.isActive,
        },
      });
    }
  });

  return NextResponse.json({
    ok: true,
    synced: {
      products: products.length,
      services: services.length,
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
