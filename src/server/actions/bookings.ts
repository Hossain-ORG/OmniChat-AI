"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activity";
import { requireModuleAction } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { formatBookingCode, formatMoney, normalizeBdPhone } from "@/lib/utils";
import { idSchema } from "@/lib/validations/common";

const bookingStatusSchema = z.object({
  id: idSchema,
  status: z.enum(["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"]),
});

export async function updateBookingStatusAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("bookings"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(bookingStatusSchema, input);
  if (!v.success) return v.result;

  const existing = await prisma.booking.findFirst({
    where: { id: v.data.id, workspaceId: workspace.id },
  });
  if (!existing) return fail(bn ? "বুকিং পাওয়া যায়নি" : "Booking not found");

  await prisma.booking.update({
    where: { id: existing.id },
    data: { status: v.data.status, seenByHuman: true, actorUserId: user.id },
  });

  await logActivity({
    workspaceId: workspace.id,
    actorUserId: user.id,
    action: "booking.status",
    summary: `${formatBookingCode(existing.bookingNumber, existing.createdAt)} → ${v.data.status}`,
    targetType: "booking",
    targetId: existing.id,
  });
  revalidatePath("/dashboard/bookings");
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: bn ? "বুকিং স্ট্যাটাস আপডেট হয়েছে" : "Booking status updated" };
}

const manualBookingSchema = z.object({
  serviceId: idSchema,
  packageName: z.string().trim().max(120).optional().or(z.literal("")),
  price: z.coerce.number().int().min(0),
  customerName: z.string().trim().min(2),
  phone: z.string().trim().min(6).max(30),
  location: z.string().trim().max(300).optional().or(z.literal("")),
  preferredDate: z.string().trim().max(80).optional().or(z.literal("")),
  preferredTime: z.string().trim().max(80).optional().or(z.literal("")),
  note: z.string().trim().max(500).optional().or(z.literal("")),
  channelType: z.enum(["MESSENGER", "INSTAGRAM", "WEB", "OTHERS"]).default("WEB"),
  status: z.enum(["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"]).default("CONFIRMED"),
});

export async function createManualBookingAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("bookings"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(manualBookingSchema, input);
  if (!v.success) return v.result;

  const service = await prisma.service.findFirst({
    where: { id: v.data.serviceId, workspaceId: workspace.id },
  });
  if (!service) {
    return fail(bn ? "নির্বাচিত সার্ভিসটি পাওয়া যায়নি" : "Selected service was not found");
  }

  const normalizedPhone = normalizeBdPhone(v.data.phone) ?? v.data.phone.trim();
  const last = await prisma.booking.findFirst({
    where: { workspaceId: workspace.id },
    orderBy: { bookingNumber: "desc" },
    select: { bookingNumber: true },
  });
  const nextNumber = (last?.bookingNumber ?? 0) + 1;

  await prisma.booking.create({
    data: {
      actorUserId: user.id,
      bookingNumber: nextNumber,
      workspaceId: workspace.id,
      serviceId: service.id,
      channelType: v.data.channelType,
      serviceTitle: service.title,
      packageName: v.data.packageName?.trim() || null,
      price: v.data.price,
      customerName: v.data.customerName.trim(),
      phone: normalizedPhone,
      location: v.data.location?.trim() || null,
      preferredDate: v.data.preferredDate?.trim() || null,
      preferredTime: v.data.preferredTime?.trim() || null,
      note: v.data.note?.trim() || null,
      source: "MANUAL",
      status: v.data.status,
      seenByHuman: true,
    },
  });

  await logActivity({
    workspaceId: workspace.id,
    actorUserId: user.id,
    action: "booking.create",
    summary: `${formatBookingCode(nextNumber, new Date())} · ${service.title}`,
    targetType: "booking",
  });
  revalidatePath("/dashboard/bookings");
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: bn ? "ম্যানুয়াল বুকিং তৈরি হয়েছে" : "Manual booking created" };
}

/** Edit a booking's details. Status is changed separately (with its own confirm), so it is not touched here. */
export async function editBookingAction(bookingId: unknown, input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("bookings"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const id = idSchema.safeParse(bookingId);
  if (!id.success) return fail(bn ? "বুকিং পাওয়া যায়নি" : "Booking not found");
  const v = validate(manualBookingSchema.omit({ status: true }), input);
  if (!v.success) return v.result;

  const existing = await prisma.booking.findFirst({ where: { id: id.data, workspaceId: workspace.id } });
  if (!existing) return fail(bn ? "বুকিং পাওয়া যায়নি" : "Booking not found");
  if (existing.status === "CANCELLED") {
    return fail(bn ? "বাতিল করা বুকিং এডিট করা যায় না। আগে স্ট্যাটাস বদলান।" : "A cancelled booking cannot be edited. Change its status first.");
  }

  const service = await prisma.service.findFirst({ where: { id: v.data.serviceId, workspaceId: workspace.id } });
  if (!service) return fail(bn ? "নির্বাচিত সার্ভিসটি পাওয়া যায়নি" : "Selected service was not found");

  const updated = await prisma.booking.update({
    where: { id: existing.id },
    data: {
      actorUserId: user.id,
      serviceId: service.id,
      // Keep the original title snapshot unless the service itself changed.
      serviceTitle: service.id === existing.serviceId ? existing.serviceTitle : service.title,
      channelType: v.data.channelType,
      packageName: v.data.packageName?.trim() || null,
      price: v.data.price,
      customerName: v.data.customerName.trim(),
      phone: normalizeBdPhone(v.data.phone) ?? v.data.phone.trim(),
      location: v.data.location?.trim() || null,
      preferredDate: v.data.preferredDate?.trim() || null,
      preferredTime: v.data.preferredTime?.trim() || null,
      note: v.data.note?.trim() || null,
      seenByHuman: true,
    },
  });

  // Leave a note in the chat the booking came from, so the team sees the change in the inbox.
  if (updated.conversationId) {
    const when = [updated.preferredDate, updated.preferredTime].filter(Boolean).join(" ");
    await prisma.message.create({
      data: {
        workspaceId: workspace.id,
        conversationId: updated.conversationId,
        role: "SYSTEM",
        content: `Booking ${formatBookingCode(updated.bookingNumber, updated.createdAt)} edited by the business — now: ${updated.serviceTitle}${updated.packageName ? ` (${updated.packageName})` : ""}${when ? `, ${when}` : ""}; fee ${formatMoney(updated.price, workspace.currency)}`,
      },
    });
  }

  await logActivity({
    workspaceId: workspace.id,
    actorUserId: user.id,
    action: "booking.edit",
    summary: formatBookingCode(updated.bookingNumber, updated.createdAt),
    targetType: "booking",
    targetId: updated.id,
  });
  revalidatePath("/dashboard/bookings");
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: bn ? "বুকিং আপডেট হয়েছে" : "Booking updated" };
}
