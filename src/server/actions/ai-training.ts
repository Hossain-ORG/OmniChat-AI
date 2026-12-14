"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireWorkspace } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { getOwnerStyleExamples, type OwnerStyleExample } from "@/lib/owner-style";

const addRuleSchema = z.object({
  rule: z.string().trim().min(3, "Write a clear instruction"),
  customerQuestion: z.string().trim().max(200).optional(),
});

const saveInstructionsSchema = z.object({
  instructions: z.string().trim(),
});

export async function addAiTrainingRuleAction(
  input: unknown,
): Promise<ActionResult<{ instructions: string }>> {
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const v = validate(addRuleSchema, input);
  if (!v.success) return v.result;

  const formattedLine = v.data.customerQuestion?.trim()
    ? `- "${v.data.customerQuestion.trim()}" → ${v.data.rule.trim()}`
    : `- ${v.data.rule.trim()}`;

  const current = (workspace.aiInstructions ?? "").trim();
  const next = current ? `${current}\n${formattedLine}` : formattedLine;

  await prisma.workspace.update({
    where: { id: workspace.id },
    data: { aiInstructions: next },
  });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/settings");
  return {
    ok: true,
    message: bn ? "AI-কে নতুন নিয়ম শেখানো হয়েছে!" : "AI trained with new rule!",
    data: { instructions: next },
  };
}

export async function updateAiTrainingInstructionsAction(
  input: unknown,
): Promise<ActionResult<{ instructions: string }>> {
  const [{ workspace }, lang] = await Promise.all([requireWorkspace(), getLang()]);
  const bn = lang === "bn";
  const v = validate(saveInstructionsSchema, input);
  if (!v.success) return v.result;

  await prisma.workspace.update({
    where: { id: workspace.id },
    data: { aiInstructions: v.data.instructions || null },
  });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/settings");
  return {
    ok: true,
    message: bn ? "AI প্রশিক্ষণ আপডেট হয়েছে!" : "AI training updated!",
    data: { instructions: v.data.instructions },
  };
}

/** The owner-reply examples the AI is currently learning tone from (already redacted). */
export async function getOwnerStyleExamplesAction(): Promise<ActionResult<{ examples: OwnerStyleExample[] }>> {
  const { workspace } = await requireWorkspace();
  const examples = await getOwnerStyleExamples(workspace.id);
  return { ok: true, message: "", data: { examples } };
}
