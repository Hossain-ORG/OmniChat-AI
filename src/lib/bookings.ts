import { z } from "zod";
import type { ChannelType, Service, Workspace } from "@prisma/client";
import { isUniqueViolation, prisma } from "@/lib/prisma";
import { formatBookingCode, normalizeBdPhone } from "@/lib/utils";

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

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const WEEKDAY_ALIASES: Record<string, (typeof WEEKDAYS)[number]> = {
  sunday: "Sunday", রবিবার: "Sunday", robibar: "Sunday",
  monday: "Monday", সোমবার: "Monday", sombar: "Monday",
  tuesday: "Tuesday", মঙ্গলবার: "Tuesday", mongolbar: "Tuesday",
  wednesday: "Wednesday", বুধবার: "Wednesday", budhbar: "Wednesday",
  thursday: "Thursday", বৃহস্পতিবার: "Thursday", brihospotibar: "Thursday",
  friday: "Friday", শুক্রবার: "Friday", shukrobar: "Friday",
  saturday: "Saturday", শনিবার: "Saturday", shonibar: "Saturday",
};

/** Today's calendar date in Bangladesh as YYYY-MM-DD. */
function dhakaToday(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/**
 * Server-side check of the requested day against the shop's weekly off days (and the past).
 * Understands ISO dates (what the AI is told to send) and plain weekday names; free text that
 * names no day is allowed through for the team to confirm.
 */
export function checkBookingDate(
  preferredDate: string | null | undefined,
  offDays: string[],
  now = new Date(),
): { ok: true } | { ok: false; error: string } {
  const raw = preferredDate?.trim();
  if (!raw) return { ok: true };
  const off = new Set(offDays.map((d) => d.trim().toLowerCase()));

  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const [, y, m, d] = iso;
    const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    if (Number.isNaN(date.getTime()) || date.getUTCDate() !== Number(d)) {
      return { ok: false, error: "preferredDate is not a valid date. Ask the customer for the date again." };
    }
    if (`${y}-${m}-${d}` < dhakaToday(now)) {
      return { ok: false, error: "preferredDate is in the past. Ask the customer for a future date." };
    }
    const weekday = WEEKDAYS[date.getUTCDay()];
    if (off.has(weekday.toLowerCase())) {
      return {
        ok: false,
        error: `${weekday} is a weekly off day (closed). Tell the customer politely and ask for another day.`,
      };
    }
    return { ok: true };
  }

  const lower = raw.toLowerCase();
  for (const [alias, weekday] of Object.entries(WEEKDAY_ALIASES)) {
    if (lower.includes(alias) && off.has(weekday.toLowerCase())) {
      return {
        ok: false,
        error: `${weekday} is a weekly off day (closed). Tell the customer politely and ask for another day.`,
      };
    }
  }
  return { ok: true };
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

  const dateCheck = checkBookingDate(args.preferredDate, params.workspace.serviceOffDays ?? []);
  if (!dateCheck.ok) {
    return { ok: false, error: dateCheck.error, missingOrInvalid: ["preferredDate"] };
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
      bookingCode: formatBookingCode(recent.bookingNumber, recent.createdAt),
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

  const effectivePrice = resolvePackagePrice(matched.packages, args.packageName) ?? matched.price;

  // Booking numbers are max+1 per workspace; two bookings at the same moment can pick the same
  // number (unique violation), so retry with a fresh number instead of failing the customer.
  const isTest = await prisma.conversation
    .findUnique({ where: { id: params.conversationId }, select: { externalUserId: true } })
    .then((c) => Boolean(c?.externalUserId.startsWith("sandbox_")));
  const created = await (async () => {
    for (let attempt = 0; ; attempt++) {
      const last = await prisma.booking.findFirst({
        where: { workspaceId: params.workspace.id },
        orderBy: { bookingNumber: "desc" },
        select: { bookingNumber: true },
      });
      const nextNumber = (last?.bookingNumber ?? 0) + 1;
      try {
        return await prisma.booking.create({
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
            isTest,
          },
        });
      } catch (error) {
        if (!isUniqueViolation(error) || attempt >= 4) throw error;
      }
    }
  })();

  return {
    ok: true,
    alreadyExisted: false,
    bookingId: created.id,
    bookingNumber: created.bookingNumber,
    bookingCode: formatBookingCode(created.bookingNumber, created.createdAt),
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
