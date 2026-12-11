"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireWorkspace } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { idSchema } from "@/lib/validations/common";

const bookingStatusSchema = z.object({
  id: idSchema,
  status: z.enum(["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"]),
});

export async function updateBookingStatusAction(input: unknown): Promise<ActionResult> {
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const v = validate(bookingStatusSchema, input);
  if (!v.success) return v.result;

  const existing = await prisma.booking.findFirst({
    where: { id: v.data.id, workspaceId: workspace.id },
  });
  if (!existing) return fail(bn ? "বুকিং পাওয়া যায়নি" : "Booking not found");

  await prisma.booking.update({
    where: { id: existing.id },
    data: { status: v.data.status, seenByHuman: true },
  });

  revalidatePath("/dashboard/bookings");
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: bn ? "বুকিং স্ট্যাটাস আপডেট হয়েছে" : "Booking status updated" };
}
