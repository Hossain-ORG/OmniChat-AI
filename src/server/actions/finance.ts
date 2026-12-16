"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSuperAdminOrNull } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { idSchema } from "@/lib/validations/common";
import { makeExpenseSchema, makeIncomeSchema, makeRenewSchema } from "@/lib/validations/finance";
import { dateFromDayKey } from "@/lib/finance-shared";
import { kickRenewalReminders } from "@/lib/finance";

async function guard() {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  return { admin, lang, bn, denied: fail(bn ? "আপনার এই কাজের অনুমতি নেই" : "You don't have permission to do that.") };
}

function done(): void {
  revalidatePath("/admin/finance");
  revalidatePath("/admin");
}

const usdOf = (v: string) => (v ? Math.round(Number(v) * 100) / 100 : null);
const textOrNull = (v: string) => v || null;

export async function saveExpenseAction(input: unknown): Promise<ActionResult> {
  const { admin, lang, bn, denied } = await guard();
  if (!admin) return denied;
  const v = validate(makeExpenseSchema(lang), input);
  if (!v.success) return v.result;
  const d = v.data;

  const renewsAt = d.renewCycle === "NONE" || !d.renewsAt ? null : dateFromDayKey(d.renewsAt);
  const data = {
    title: d.title,
    category: d.category,
    vendor: textOrNull(d.vendor),
    amountBdt: d.amountBdt,
    usdAmount: usdOf(d.usdAmount),
    note: textOrNull(d.note),
    paidAt: dateFromDayKey(d.paidAt),
    renewCycle: renewsAt ? d.renewCycle : ("NONE" as const),
    renewsAt,
  };

  if (d.id) {
    const existing = await prisma.financeExpense.findUnique({ where: { id: d.id }, select: { renewsAt: true, renewedAt: true, renewCycle: true } });
    if (!existing) return fail(bn ? "খরচটি পাওয়া যায়নি" : "Expense not found");
    // An already renewed payment keeps its history; only the newest one carries the renewal.
    const renewal = existing.renewedAt ? { renewCycle: existing.renewCycle, renewsAt: existing.renewsAt } : {};
    // A new renewal date earns fresh reminders.
    const moved = !existing.renewedAt && (existing.renewsAt?.getTime() ?? null) !== (renewsAt?.getTime() ?? null);
    await prisma.financeExpense.update({
      where: { id: d.id },
      data: { ...data, ...renewal, ...(moved ? { reminded7At: null, reminded1At: null } : {}) },
    });
  } else {
    await prisma.financeExpense.create({ data: { ...data, createdById: admin.id } });
  }
  kickRenewalReminders();
  done();
  return { ok: true, message: bn ? "খরচ সেভ হয়েছে" : "Expense saved" };
}

export async function deleteExpenseAction(id: unknown): Promise<ActionResult> {
  const { admin, bn, denied } = await guard();
  if (!admin) return denied;
  const v = validate(idSchema, id);
  if (!v.success) return v.result;

  const row = await prisma.financeExpense.findUnique({ where: { id: v.data }, select: { previousId: true, renewedAt: true } });
  if (!row) return fail(bn ? "খরচটি পাওয়া যায়নি" : "Expense not found");
  await prisma.$transaction(async (tx) => {
    await tx.financeExpense.delete({ where: { id: v.data } });
    // Deleting the newest payment of a renewal undoes that renewal: the one before waits again.
    if (row.previousId && !row.renewedAt) {
      await tx.financeExpense.updateMany({ where: { id: row.previousId }, data: { renewedAt: null } });
    }
  });
  done();
  return { ok: true, message: bn ? "খরচ মুছে ফেলা হয়েছে" : "Expense deleted" };
}

/** Records the payment for the next period and moves the renewal onto it. */
export async function renewExpenseAction(input: unknown): Promise<ActionResult> {
  const { admin, lang, bn, denied } = await guard();
  if (!admin) return denied;
  const v = validate(makeRenewSchema(lang), input);
  if (!v.success) return v.result;
  const d = v.data;

  const old = await prisma.financeExpense.findUnique({ where: { id: d.id } });
  if (!old) return fail(bn ? "খরচটি পাওয়া যায়নি" : "Expense not found");
  if (old.renewedAt || !old.renewsAt) return fail(bn ? "এটা আগেই রিনিউ করা হয়েছে" : "This was already renewed");

  const renewsAt = d.renewsAt ? dateFromDayKey(d.renewsAt) : null;
  const now = new Date();
  try {
    await prisma.$transaction(async (tx) => {
      // Claim first so two clicks can't renew twice.
      const claimed = await tx.financeExpense.updateMany({ where: { id: old.id, renewedAt: null }, data: { renewedAt: now } });
      if (claimed.count === 0) throw new Error("already-renewed");
      await tx.financeExpense.create({
        data: {
          title: old.title,
          category: old.category,
          vendor: old.vendor,
          amountBdt: d.amountBdt,
          usdAmount: usdOf(d.usdAmount),
          note: textOrNull(d.note),
          paidAt: dateFromDayKey(d.paidAt),
          renewCycle: renewsAt ? old.renewCycle : "NONE",
          renewsAt,
          previousId: old.id,
          createdById: admin.id,
        },
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message === "already-renewed") return fail(bn ? "এটা আগেই রিনিউ করা হয়েছে" : "This was already renewed");
    throw err;
  }
  kickRenewalReminders();
  done();
  return {
    ok: true,
    message: renewsAt
      ? bn
        ? `রিনিউ হয়েছে। পরের রিনিউ ${d.renewsAt.split("-").reverse().join("/")}`
        : `Renewed. Next renewal ${d.renewsAt}`
      : bn
        ? "পেমেন্ট যোগ হয়েছে। এরপর আর রিনিউ মনে করানো হবে না।"
        : "Payment added. No further renewal reminders.",
  };
}

/** "I won't renew this": the item stays in the books but stops asking for renewal. */
export async function stopRenewalAction(id: unknown): Promise<ActionResult> {
  const { admin, bn, denied } = await guard();
  if (!admin) return denied;
  const v = validate(idSchema, id);
  if (!v.success) return v.result;
  const res = await prisma.financeExpense.updateMany({
    where: { id: v.data, renewedAt: null },
    data: { renewCycle: "NONE", renewsAt: null, reminded7At: null, reminded1At: null },
  });
  if (res.count === 0) return fail(bn ? "খরচটি পাওয়া যায়নি" : "Expense not found");
  done();
  return { ok: true, message: bn ? "রিনিউ বন্ধ হয়েছে, আর মনে করানো হবে না" : "Renewal stopped" };
}

export async function saveIncomeAction(input: unknown): Promise<ActionResult> {
  const { admin, lang, bn, denied } = await guard();
  if (!admin) return denied;
  const v = validate(makeIncomeSchema(lang), input);
  if (!v.success) return v.result;
  const d = v.data;
  const data = {
    title: d.title,
    source: textOrNull(d.source),
    amountBdt: d.amountBdt,
    note: textOrNull(d.note),
    receivedAt: dateFromDayKey(d.receivedAt),
  };
  if (d.id) {
    const res = await prisma.financeIncome.updateMany({ where: { id: d.id }, data });
    if (res.count === 0) return fail(bn ? "আয়টি পাওয়া যায়নি" : "Income not found");
  } else {
    await prisma.financeIncome.create({ data: { ...data, createdById: admin.id } });
  }
  done();
  return { ok: true, message: bn ? "আয় সেভ হয়েছে" : "Income saved" };
}

export async function deleteIncomeAction(id: unknown): Promise<ActionResult> {
  const { admin, bn, denied } = await guard();
  if (!admin) return denied;
  const v = validate(idSchema, id);
  if (!v.success) return v.result;
  const res = await prisma.financeIncome.deleteMany({ where: { id: v.data } });
  if (res.count === 0) return fail(bn ? "আয়টি পাওয়া যায়নি" : "Income not found");
  done();
  return { ok: true, message: bn ? "আয় মুছে ফেলা হয়েছে" : "Income deleted" };
}
