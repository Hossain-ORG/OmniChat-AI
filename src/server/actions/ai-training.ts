"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireModuleAction } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { getOwnerStyleExamples, type OwnerStyleExample } from "@/lib/owner-style";
import { idSchema } from "@/lib/validations/common";

/** Each taught rule is one short correction. */
const TRAINING_RULE_MAX = 300;
/** Taught rules a workspace can keep; the AI reads all of them on every reply. */
const MAX_RULES = 100;

export interface TrainingRuleView {
  id: string;
  question: string | null;
  rule: string;
  updatedAt: string;
}

function ruleText(bn: boolean) {
  return z
    .string()
    .trim()
    .min(3, bn ? "কমপক্ষে ৩ অক্ষরের একটি নির্দেশনা লিখুন" : "Write at least 3 characters")
    .max(TRAINING_RULE_MAX, bn ? "সর্বোচ্চ ৩০০ অক্ষর লেখা যাবে" : "At most 300 characters");
}

function toView(r: { id: string; question: string | null; rule: string; updatedAt: Date }): TrainingRuleView {
  return { id: r.id, question: r.question, rule: r.rule, updatedAt: r.updatedAt.toISOString() };
}

function revalidate() {
  revalidatePath("/dashboard");
}

/** Rules taught from the test chat, newest first. */
export async function listAiTrainingRulesAction(): Promise<ActionResult<{ rules: TrainingRuleView[] }>> {
  const guard = await requireModuleAction("inbox", { view: true });
  if (guard.denied) return guard.denied;
  const { workspace } = guard.ctx;
  const rules = await prisma.aiTrainingRule.findMany({
    where: { workspaceId: workspace.id },
    orderBy: { createdAt: "desc" },
  });
  return { ok: true, message: "", data: { rules: rules.map(toView) } };
}

export async function addAiTrainingRuleAction(input: unknown): Promise<ActionResult<{ rule: TrainingRuleView }>> {
  const [guard, lang] = await Promise.all([requireModuleAction("inbox"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(
    z.object({ rule: ruleText(bn), customerQuestion: z.string().trim().max(300).optional() }),
    input,
  );
  if (!v.success) return v.result;

  const count = await prisma.aiTrainingRule.count({ where: { workspaceId: workspace.id } });
  if (count >= MAX_RULES) {
    return fail(
      bn
        ? `সর্বোচ্চ ${MAX_RULES}টি নিয়ম রাখা যায়। পুরোনো কোনো নিয়ম মুছে বা এডিট করে নিন।`
        : `You can keep up to ${MAX_RULES} rules. Delete or edit an older one first.`,
    );
  }

  const created = await prisma.aiTrainingRule.create({
    data: { workspaceId: workspace.id, rule: v.data.rule, question: v.data.customerQuestion?.trim() || null },
  });
  revalidate();
  return { ok: true, message: bn ? "AI-কে নতুন নিয়ম শেখানো হয়েছে!" : "AI trained with new rule!", data: { rule: toView(created) } };
}

export async function updateAiTrainingRuleAction(input: unknown): Promise<ActionResult<{ rule: TrainingRuleView }>> {
  const [guard, lang] = await Promise.all([requireModuleAction("inbox"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(z.object({ id: idSchema, rule: ruleText(bn) }), input);
  if (!v.success) return v.result;

  const updated = await prisma.aiTrainingRule.updateMany({
    where: { id: v.data.id, workspaceId: workspace.id },
    data: { rule: v.data.rule },
  });
  if (updated.count !== 1) return fail(bn ? "নিয়মটি পাওয়া যায়নি" : "Rule not found");
  const row = await prisma.aiTrainingRule.findUniqueOrThrow({ where: { id: v.data.id } });
  revalidate();
  return { ok: true, message: bn ? "নিয়ম আপডেট হয়েছে" : "Rule updated", data: { rule: toView(row) } };
}

export async function deleteAiTrainingRuleAction(input: unknown): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("inbox"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace } = guard.ctx;
  const bn = lang === "bn";
  const v = validate(z.object({ id: idSchema }), input);
  if (!v.success) return v.result;

  const deleted = await prisma.aiTrainingRule.deleteMany({ where: { id: v.data.id, workspaceId: workspace.id } });
  if (deleted.count !== 1) return fail(bn ? "নিয়মটি পাওয়া যায়নি" : "Rule not found");
  revalidate();
  return { ok: true, message: bn ? "নিয়ম মুছে ফেলা হয়েছে" : "Rule deleted" };
}

/** The owner-reply examples the AI is currently learning tone from (already redacted). */
export async function getOwnerStyleExamplesAction(): Promise<ActionResult<{ examples: OwnerStyleExample[] }>> {
  const guard = await requireModuleAction("inbox", { view: true });
  if (guard.denied) return guard.denied;
  const { workspace } = guard.ctx;
  const examples = await getOwnerStyleExamples(workspace.id);
  return { ok: true, message: "", data: { examples } };
}
