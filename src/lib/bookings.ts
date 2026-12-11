import { z } from "zod";
import type { ChannelType, Service, Workspace } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { normalizeBdPhone } from "@/lib/utils";

export const createBookingArgsSchema = z.object({
  customerName: z.string().trim().min(2, "customerName is missing"),
  phone: z.string().trim().min(6, "phone is missing"),
  serviceId: z.string().trim().nullish(),
  serviceTitle: z.string().trim().nullish(),
  packageName: z.string().trim().max(120).nullish(),
  preferredDate: z.string().trim().max(80).nullish(),
  preferredTime: z.string().trim().max(80).nullish(),
  location: z.string().trim().max(300).nullish(),
  note: z.string().trim().max(500).nullish(),
});

export type BookingToolResult =
  | {
      ok: true;
      alreadyExisted: boolean;
      bookingId: string;
      bookingNumber: number;
      bookingCode: string;
      serviceTitle: string;
      packageName: string | null;
      price: number;
      customerName: string;
      phone: string;
      preferredDate: string | null;
      preferredTime: string | null;
      location: string | null;
      currency: string;
      paymentPolicy: string | null;
    }
  | {
      ok: false;
      error: string;
      missingOrInvalid?: string[];
      availableServices?: Array<{ id: string; title: string; price: number; duration: string | null }>;
    };

function findMatchingService(services: Service[], serviceId?: string | null, serviceTitle?: string | null): Service | null {
  if (serviceId) {
    const byId = services.find((s) => s.id === serviceId);
    if (byId) return byId;
  }
  const q = serviceTitle?.trim().toLowerCase();
  if (q) {
    const exact = services.find((s) => s.title.trim().toLowerCase() === q);
    if (exact) return exact;
    const partial = services.find((s) => {
      const t = s.title.toLowerCase();
      return t.includes(q) || q.includes(t);
    });
    if (partial) return partial;
  }
  if (services.length === 1) return services[0];
  return null;
}

function resolvePackagePrice(packagesRaw: string | null, packageName?: string | null): number | null {
  if (!packagesRaw || !packageName?.trim()) return null;
  const q = packageName.trim().toLowerCase();
  const segments = packagesRaw
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);

  for (const seg of segments) {
    const colonIdx = seg.indexOf(":");
    if (colonIdx === -1) continue;
    const label = seg.slice(0, colonIdx).trim().toLowerCase();
    const rawAmount = seg.slice(colonIdx + 1).replace(/[^\d]/g, "");
    if (!label || !rawAmount) continue;
    if (label === q || label.includes(q) || q.includes(label)) {
      const parsed = Number.parseInt(rawAmount, 10);
      if (Number.isFinite(parsed) && parsed >= 0) return parsed;
    }
  }
  return null;
}

export async function createBookingFromAi(params: {
  workspace: Workspace;
  conversationId: string;
  channelType: ChannelType;
  rawArgs: unknown;
}): Promise<BookingToolResult> {
  const parsed = createBookingArgsSchema.safeParse(params.rawArgs);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Missing or invalid booking details.",
      missingOrInvalid: parsed.error.issues.map((i) => i.message),
    };
  }

  const args = parsed.data;
  const normalizedPhone = normalizeBdPhone(args.phone);
  if (!normalizedPhone) {
    return {
      ok: false,
      error: "Invalid Bangladeshi mobile number. Ask the customer for an 11-digit number like 017XXXXXXXX.",
      missingOrInvalid: ["phone"],
    };
  }

  const services = await prisma.service.findMany({
    where: { workspaceId: params.workspace.id, isActive: true },
    orderBy: { createdAt: "desc" },
  });

  const matched = findMatchingService(services, args.serviceId, args.serviceTitle);
  if (!matched) {
    return {
      ok: false,
      error: "Could not match the requested service. Ask the customer which service they want to book.",
      availableServices: services.map((s) => ({
        id: s.id,
        title: s.title,
        price: s.price,
        duration: s.duration,
      })),
    };
  }

  // Deduplicate rapid double-tool-calls in the same conversation within 2 minutes
  const twoMinAgo = new Date(Date.now() - 2 * 60 * 1000);
  const recent = await prisma.booking.findFirst({
    where: {
      workspaceId: params.workspace.id,
      conversationId: params.conversationId,
      serviceId: matched.id,
      createdAt: { gte: twoMinAgo },
    },
    orderBy: { createdAt: "desc" },
  });

  if (recent) {
    return {
      ok: true,
      alreadyExisted: true,
      bookingId: recent.id,
      bookingNumber: recent.bookingNumber,
      bookingCode: `BK-${String(recent.bookingNumber).padStart(4, "0")}`,
      serviceTitle: recent.serviceTitle,
      packageName: recent.packageName,
      price: recent.price,
      customerName: recent.customerName,
      phone: recent.phone,
      preferredDate: recent.preferredDate,
      preferredTime: recent.preferredTime,
      location: recent.location,
      currency: params.workspace.currency,
      paymentPolicy: params.workspace.paymentPolicy,
    };
  }

  const last = await prisma.booking.findFirst({
    where: { workspaceId: params.workspace.id },
    orderBy: { bookingNumber: "desc" },
    select: { bookingNumber: true },
  });
  const nextNumber = (last?.bookingNumber ?? 0) + 1;
  const effectivePrice = resolvePackagePrice(matched.packages, args.packageName) ?? matched.price;

  const created = await prisma.booking.create({
    data: {
      bookingNumber: nextNumber,
      workspaceId: params.workspace.id,
      conversationId: params.conversationId,
      serviceId: matched.id,
      channelType: params.channelType,
      serviceTitle: matched.title,
      packageName: args.packageName?.trim() || null,
      price: effectivePrice,
      customerName: args.customerName.trim(),
      phone: normalizedPhone,
      location: args.location?.trim() || null,
      preferredDate: args.preferredDate?.trim() || null,
      preferredTime: args.preferredTime?.trim() || null,
      note: args.note?.trim() || null,
      source: "AI",
      status: "PENDING",
      seenByHuman: false,
    },
  });

  return {
    ok: true,
    alreadyExisted: false,
    bookingId: created.id,
    bookingNumber: created.bookingNumber,
    bookingCode: `BK-${String(created.bookingNumber).padStart(4, "0")}`,
    serviceTitle: created.serviceTitle,
    packageName: created.packageName,
    price: created.price,
    customerName: created.customerName,
    phone: created.phone,
    preferredDate: created.preferredDate,
    preferredTime: created.preferredTime,
    location: created.location,
    currency: params.workspace.currency,
    paymentPolicy: params.workspace.paymentPolicy,
  };
}
