import { z } from "zod";
import type { ChannelType, DeliveryArea, Product, Workspace } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { normalizeBdPhone } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Argument schema for the `createOrder` AI tool (LLMs sometimes send null for
// optional fields, so optional values are `nullish`).
// ---------------------------------------------------------------------------

const orderItemArgSchema = z
  .object({
    productId: z.string().trim().nullish(),
    productName: z.string().trim().nullish(),
    quantity: z.coerce.number().int().min(1, "Quantity must be at least 1").max(100),
    variant: z.string().trim().max(120).nullish(),
  })
  .refine((item) => Boolean(item.productId || item.productName), {
    message: "Each item needs a productId or productName",
  });

export const createOrderArgsSchema = z.object({
  customerName: z.string().trim().min(2, "customerName is missing"),
  phone: z.string().trim().min(6, "phone is missing"),
  address: z.string().trim().min(8, "a complete delivery address is missing"),
  deliveryArea: z.enum(["INSIDE_DHAKA", "OUTSIDE_DHAKA"]).nullish(),
  items: z.array(orderItemArgSchema).min(1, "at least one product is required").max(20),
  note: z.string().trim().max(500).nullish(),
});

export type CreateOrderArgs = z.infer<typeof createOrderArgsSchema>;

export interface OrderToolSuccess {
  ok: true;
  alreadyExisted: boolean;
  orderId: string;
  orderNumber: number;
  status: "PENDING";
  customerName: string;
  phone: string;
  address: string;
  deliveryArea: DeliveryArea;
  items: Array<{ title: string; quantity: number; unitPrice: number; lineTotal: number; variant: string | null }>;
  subtotal: number;
  deliveryCharge: number;
  total: number;
  currency: string;
  paymentPolicy: string | null;
  instructions: string;
}

export interface OrderToolFailure {
  ok: false;
  error: string;
  missingOrInvalid?: string[];
  availableProducts?: Array<{ id: string; title: string; price: number; stock: number }>;
}

export type OrderToolResult = OrderToolSuccess | OrderToolFailure;

class OrderError extends Error {}

// ---------------------------------------------------------------------------
// Product resolution (by id, else fuzzy title match – handles Bangla/Banglish names loosely)
// ---------------------------------------------------------------------------

function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function resolveProduct(
  products: Product[],
  item: { productId?: string | null; productName?: string | null },
): Product | null {
  if (item.productId) {
    const byId = products.find((p) => p.id === item.productId);
    if (byId) return byId;
  }
  const rawName = item.productName ?? item.productId;
  if (!rawName) return null;
  const query = normalizeName(rawName);
  if (!query) return null;

  const exact = products.find((p) => normalizeName(p.title) === query);
  if (exact) return exact;

  const contains = products.filter((p) => {
    const title = normalizeName(p.title);
    return title.includes(query) || query.includes(title);
  });
  if (contains.length === 1) return contains[0];

  const queryTokens = new Set(query.split(" ").filter((t) => t.length > 1));
  if (queryTokens.size === 0) return null;
  let best: { product: Product; score: number } | null = null;
  for (const product of contains.length > 1 ? contains : products) {
    const titleTokens = normalizeName(product.title).split(" ");
    const hits = titleTokens.filter((t) => queryTokens.has(t)).length;
    const score = hits / Math.max(titleTokens.length, queryTokens.size);
    if (!best || score > best.score) best = { product, score };
  }
  return best && best.score >= 0.5 ? best.product : null;
}

export function inferDeliveryArea(address: string): DeliveryArea {
  return /dhaka|ঢাকা|dhk/i.test(address) ? "INSIDE_DHAKA" : "OUTSIDE_DHAKA";
}

// ---------------------------------------------------------------------------
// createOrder tool implementation
// ---------------------------------------------------------------------------

export async function createOrderFromAi(params: {
  workspace: Workspace;
  conversationId: string;
  channelType: ChannelType;
  rawArgs: unknown;
}): Promise<OrderToolResult> {
  const { workspace, conversationId, channelType } = params;

  const parsed = createOrderArgsSchema.safeParse(params.rawArgs);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Order NOT created. Ask the customer for the missing/invalid information, then try again.",
      missingOrInvalid: parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`),
    };
  }
  const args = parsed.data;

  const phone = normalizeBdPhone(args.phone);
  if (!phone) {
    return {
      ok: false,
      error: "Order NOT created. The phone number is invalid. Ask for a valid 11-digit Bangladeshi mobile number (01XXXXXXXXX).",
      missingOrInvalid: ["phone"],
    };
  }

  const products = await prisma.product.findMany({ where: { workspaceId: workspace.id, isActive: true } });
  const catalog = products.map((p) => ({ id: p.id, title: p.title, price: p.price, stock: p.stock }));

  const resolved: Array<{ product: Product; quantity: number; variant: string | null }> = [];
  for (const item of args.items) {
    const product = resolveProduct(products, item);
    if (!product) {
      return {
        ok: false,
        error: `Order NOT created. Product "${item.productName ?? item.productId}" was not found in the catalog. Ask the customer to choose from the available products.`,
        availableProducts: catalog,
      };
    }
    const existing = resolved.find((r) => r.product.id === product.id && r.variant === (item.variant ?? null));
    if (existing) existing.quantity += item.quantity;
    else resolved.push({ product, quantity: item.quantity, variant: item.variant ?? null });
  }

  for (const line of resolved) {
    if (line.product.stock < line.quantity) {
      return {
        ok: false,
        error:
          line.product.stock <= 0
            ? `Order NOT created. "${line.product.title}" is out of stock. Apologise and suggest alternatives.`
            : `Order NOT created. Only ${line.product.stock} unit(s) of "${line.product.title}" are in stock. Ask the customer to reduce the quantity.`,
        availableProducts: catalog,
      };
    }
  }

  const deliveryArea: DeliveryArea = args.deliveryArea ?? inferDeliveryArea(args.address);
  const deliveryCharge =
    deliveryArea === "INSIDE_DHAKA" ? workspace.deliveryChargeInsideDhaka : workspace.deliveryChargeOutsideDhaka;
  const items = resolved.map((line) => ({
    productId: line.product.id,
    productTitle: line.product.title,
    unitPrice: line.product.price,
    quantity: line.quantity,
    variant: line.variant,
    lineTotal: line.product.price * line.quantity,
  }));
  const subtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
  const total = subtotal + deliveryCharge;

  // Idempotency guard: the model may call the tool twice for the same request.
  const recentDuplicate = await prisma.order.findFirst({
    where: {
      workspaceId: workspace.id,
      conversationId,
      phone,
      total,
      status: "PENDING",
      createdAt: { gte: new Date(Date.now() - 10 * 60 * 1000) },
    },
    include: { items: true },
    orderBy: { createdAt: "desc" },
  });
  const sameItems =
    recentDuplicate &&
    recentDuplicate.items.length === items.length &&
    items.every((i) => recentDuplicate.items.some((d) => d.productId === i.productId && d.quantity === i.quantity));

  if (recentDuplicate && sameItems) {
    return buildSuccess(workspace, recentDuplicate.id, recentDuplicate.orderNumber, true, {
      customerName: recentDuplicate.customerName,
      phone,
      address: recentDuplicate.address,
      deliveryArea: recentDuplicate.deliveryArea,
      items,
      subtotal,
      deliveryCharge: recentDuplicate.deliveryCharge,
      total,
    });
  }

  try {
    const order = await prisma.$transaction(async (tx) => {
      for (const line of items) {
        // Conditional decrement prevents overselling under concurrency.
        const updated = await tx.product.updateMany({
          where: { id: line.productId, workspaceId: workspace.id, stock: { gte: line.quantity } },
          data: { stock: { decrement: line.quantity } },
        });
        if (updated.count !== 1) throw new OrderError(`"${line.productTitle}" just went out of stock.`);
      }
      return tx.order.create({
        data: {
          workspaceId: workspace.id,
          conversationId,
          channelType,
          customerName: args.customerName,
          phone,
          address: args.address,
          deliveryArea,
          subtotal,
          deliveryCharge,
          total,
          note: args.note ?? null,
          items: { create: items },
        },
      });
    });

    if (args.customerName) {
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { customerName: args.customerName },
      });
    }

    return buildSuccess(workspace, order.id, order.orderNumber, false, {
      customerName: order.customerName,
      phone,
      address: order.address,
      deliveryArea,
      items,
      subtotal,
      deliveryCharge,
      total,
    });
  } catch (error) {
    if (error instanceof OrderError) {
      return { ok: false, error: `Order NOT created. ${error.message}`, availableProducts: catalog };
    }
    throw error;
  }
}

function buildSuccess(
  workspace: Workspace,
  orderId: string,
  orderNumber: number,
  alreadyExisted: boolean,
  data: {
    customerName: string;
    phone: string;
    address: string;
    deliveryArea: DeliveryArea;
    items: Array<{ productTitle: string; quantity: number; unitPrice: number; lineTotal: number; variant: string | null }>;
    subtotal: number;
    deliveryCharge: number;
    total: number;
  },
): OrderToolSuccess {
  return {
    ok: true,
    alreadyExisted,
    orderId,
    orderNumber,
    status: "PENDING",
    customerName: data.customerName,
    phone: data.phone,
    address: data.address,
    deliveryArea: data.deliveryArea,
    items: data.items.map((i) => ({
      title: i.productTitle,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      lineTotal: i.lineTotal,
      variant: i.variant,
    })),
    subtotal: data.subtotal,
    deliveryCharge: data.deliveryCharge,
    total: data.total,
    currency: workspace.currency,
    paymentPolicy: workspace.paymentPolicy,
    instructions:
      "Order saved successfully. Thank the customer politely and confirm: order number, items with quantity, subtotal, delivery charge, total payable, delivery address and phone. Mention the payment policy and that the team will call to confirm.",
  };
}

/** Restore stock when an order is cancelled (and deduct again if un-cancelled). */
export async function updateOrderStatus(
  workspaceId: string,
  orderId: string,
  status: "PENDING" | "CONFIRMED" | "CANCELLED",
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({ where: { id: orderId, workspaceId }, include: { items: true } });
    if (!order) throw new Error("Order not found");
    if (order.status === status) return;

    const wasCancelled = order.status === "CANCELLED";
    const willBeCancelled = status === "CANCELLED";

    for (const item of order.items) {
      if (!item.productId) continue;
      if (!wasCancelled && willBeCancelled) {
        await tx.product.updateMany({
          where: { id: item.productId, workspaceId },
          data: { stock: { increment: item.quantity } },
        });
      } else if (wasCancelled && !willBeCancelled) {
        const updated = await tx.product.updateMany({
          where: { id: item.productId, workspaceId, stock: { gte: item.quantity } },
          data: { stock: { decrement: item.quantity } },
        });
        if (updated.count !== 1) throw new Error(`Not enough stock to re-open order (${item.productTitle})`);
      }
    }
    await tx.order.update({ where: { id: order.id }, data: { status } });
  });
}
