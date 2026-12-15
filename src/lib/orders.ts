import { z } from "zod";
import type { ChannelType, DeliveryArea, Product, Workspace } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { baseDeliveryCharge, effectiveDeliveryCharge } from "@/lib/delivery";
import { formatOrderCode, normalizeBdPhone } from "@/lib/utils";
import type { CreateManualOrderInput } from "@/lib/validations/order";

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
  /** The only order number the customer should ever see, e.g. 122600004. */
  orderCode: string;
  status: "PENDING";
  customerName: string;
  phone: string;
  address: string;
  deliveryArea: DeliveryArea;
  items: Array<{ title: string; quantity: number; unitPrice: number; lineTotal: number; variant: string | null }>;
  subtotal: number;
  /** Delivery charge actually charged (offer applied). */
  deliveryCharge: number;
  /** Regular delivery charge before the offer; only set while an offer lowered it. */
  regularDeliveryCharge?: number;
  /** Taka saved on delivery by the offer; only set while an offer lowered it. */
  deliveryDiscount?: number;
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
  const deliveryCharge = effectiveDeliveryCharge(workspace, deliveryArea);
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

  try {
    const isTest = await prisma.conversation
      .findUnique({ where: { id: conversationId }, select: { externalUserId: true } })
      .then((c) => Boolean(c?.externalUserId.startsWith("sandbox_")));
    const outcome = await prisma.$transaction(async (tx) => {
      // Two customer messages arriving together start two AI runs that can both call createOrder at the
      // same moment. Lock per conversation so the second one waits and then finds the first order.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"order:" + conversationId}))`;

      // Idempotency guard: the model may call the tool twice for the same request.
      // Same chat + phone + items within 10 minutes counts as the same order, even if the second run
      // guessed a different delivery area (and so a different total).
      const recentDuplicate = await tx.order.findFirst({
        where: {
          workspaceId: workspace.id,
          conversationId,
          phone,
          status: "PENDING",
          source: "AI",
          createdAt: { gte: new Date(Date.now() - 10 * 60 * 1000) },
        },
        include: { items: true },
        orderBy: { createdAt: "desc" },
      });
      const sameItems =
        recentDuplicate &&
        recentDuplicate.items.length === items.length &&
        items.every((i) => recentDuplicate.items.some((d) => d.productId === i.productId && d.quantity === i.quantity));
      if (recentDuplicate && sameItems) return { order: recentDuplicate, alreadyExisted: true };

      for (const line of items) {
        // Conditional decrement prevents overselling under concurrency.
        const updated = await tx.product.updateMany({
          where: { id: line.productId, workspaceId: workspace.id, stock: { gte: line.quantity } },
          data: { stock: { decrement: line.quantity } },
        });
        if (updated.count !== 1) throw new OrderError(`"${line.productTitle}" just went out of stock.`);
      }
      const agg = await tx.order.aggregate({
        where: { workspaceId: workspace.id },
        _max: { orderNumber: true },
      });
      const nextOrderNumber = (agg._max.orderNumber ?? 0) + 1;

      const created = await tx.order.create({
        data: {
          orderNumber: nextOrderNumber,
          workspaceId: workspace.id,
          conversationId,
          channelType,
          source: "AI",
          // Only the dashboard's AI test chat (sandbox visitors) makes test orders; real website
          // widget orders are real sales.
          isTest,
          seenByHuman: false,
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
      return { order: created, alreadyExisted: false };
    });
    const { order, alreadyExisted } = outcome;

    if (args.customerName && !alreadyExisted) {
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { customerName: args.customerName },
      });
    }

    return buildSuccess(workspace, order.id, order.orderNumber, order.createdAt, alreadyExisted, {
      customerName: order.customerName,
      phone,
      address: order.address,
      deliveryArea: order.deliveryArea,
      items,
      subtotal: order.subtotal,
      deliveryCharge: order.deliveryCharge,
      regularDeliveryCharge: baseDeliveryCharge(workspace, order.deliveryArea),
      total: order.total,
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
  createdAt: Date,
  alreadyExisted: boolean,
  data: {
    customerName: string;
    phone: string;
    address: string;
    deliveryArea: DeliveryArea;
    items: Array<{ productTitle: string; quantity: number; unitPrice: number; lineTotal: number; variant: string | null }>;
    subtotal: number;
    deliveryCharge: number;
    regularDeliveryCharge: number;
    total: number;
  },
): OrderToolSuccess {
  const orderCode = formatOrderCode(orderNumber, createdAt);
  const discounted = data.regularDeliveryCharge > data.deliveryCharge;
  const money = (v: number) => `${v} ${workspace.currency}`;
  const deliveryLine = discounted
    ? `Delivery: show the regular charge ${money(data.regularDeliveryCharge)} and that with the delivery offer the customer pays only ${money(data.deliveryCharge)} (saves ${money(data.regularDeliveryCharge - data.deliveryCharge)}).`
    : `Delivery charge: ${money(data.deliveryCharge)}.`;
  return {
    ok: true,
    alreadyExisted,
    orderId,
    orderCode,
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
    ...(discounted
      ? { regularDeliveryCharge: data.regularDeliveryCharge, deliveryDiscount: data.regularDeliveryCharge - data.deliveryCharge }
      : {}),
    total: data.total,
    currency: workspace.currency,
    paymentPolicy: workspace.paymentPolicy,
    instructions: alreadyExisted
      ? `This order was ALREADY booked a moment ago as order ${orderCode}; no new order was created. Do NOT send another full confirmation. If the customer has not yet been told, confirm it once; otherwise just say briefly that order ${orderCode} is already booked.`
      : `Order saved successfully. Thank the customer politely and confirm: order number ${orderCode} (write it exactly like this, never a short number like #3), items with quantity, subtotal, ${deliveryLine} Total payable ${money(data.total)}, delivery address and phone. Mention the payment policy and that the team will call to confirm.`,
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

export async function createManualOrder(
  workspace: Workspace,
  input: CreateManualOrderInput,
): Promise<{ orderId: string; orderNumber: number; orderCode: string }> {
  const phone = normalizeBdPhone(input.phone);
  if (!phone) throw new Error("Enter a valid Bangladeshi mobile number (01XXXXXXXXX or +8801XXXXXXXXX).");
  const products = await prisma.product.findMany({
    where: { workspaceId: workspace.id, id: { in: input.items.map((i) => i.productId) } },
  });
  const byId = new Map(products.map((p) => [p.id, p]));

  const merged: Array<{
    productId: string;
    productTitle: string;
    unitPrice: number;
    quantity: number;
    variant: string | null;
    lineTotal: number;
  }> = [];

  for (const rawItem of input.items) {
    const product = byId.get(rawItem.productId);
    if (!product) throw new Error("Selected product was not found.");
    const variant = rawItem.variant?.trim() || null;
    const existing = merged.find((m) => m.productId === product.id && m.variant === variant);
    if (existing) {
      existing.quantity += rawItem.quantity;
      existing.lineTotal = existing.unitPrice * existing.quantity;
    } else {
      merged.push({
        productId: product.id,
        productTitle: product.title,
        unitPrice: product.price,
        quantity: rawItem.quantity,
        variant,
        lineTotal: product.price * rawItem.quantity,
      });
    }
  }

  const subtotal = merged.reduce((sum, i) => sum + i.lineTotal, 0);
  const total = subtotal + input.deliveryCharge;

  const order = await prisma.$transaction(async (tx) => {
    for (const line of merged) {
      const updated = await tx.product.updateMany({
        where: { id: line.productId, workspaceId: workspace.id, stock: { gte: line.quantity } },
        data: { stock: { decrement: line.quantity } },
      });
      if (updated.count !== 1) throw new Error(`"${line.productTitle}" does not have enough stock.`);
    }

    const agg = await tx.order.aggregate({
      where: { workspaceId: workspace.id },
      _max: { orderNumber: true },
    });
    const nextOrderNumber = (agg._max.orderNumber ?? 0) + 1;

    return tx.order.create({
      data: {
        orderNumber: nextOrderNumber,
        workspaceId: workspace.id,
        channelType: input.channelType,
        source: "MANUAL",
        isTest: input.isTest,
        seenByHuman: true,
        customerName: input.customerName.trim(),
        phone,
        address: input.address.trim(),
        deliveryArea: input.deliveryArea,
        subtotal,
        deliveryCharge: input.deliveryCharge,
        total,
        status: input.status,
        note: input.note?.trim() || null,
        items: { create: merged },
      },
    });
  });

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    orderCode: formatOrderCode(order.orderNumber, order.createdAt),
  };
}
