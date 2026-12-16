"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSuperAdminOrNull } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { idSchema } from "@/lib/validations/common";
import { makeAiKeySchema } from "@/lib/validations/ai-keys";
import { encryptApiKey, invalidateAiKeyCache, keyHintOf, listProviderModels, resetEnvKeyState, testAiKey } from "@/lib/ai-keys";
import { AI_PROVIDER_IDS } from "@/lib/ai-providers";

async function guard() {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  return { admin, lang, bn, denied: fail(bn ? "আপনার এই কাজের অনুমতি নেই" : "You don't have permission to do that.") };
}

function done(): void {
  invalidateAiKeyCache();
  revalidatePath("/admin/ai-keys");
  revalidatePath("/admin");
}

export async function saveAiKeyAction(input: unknown): Promise<ActionResult> {
  const { admin, lang, bn, denied } = await guard();
  if (!admin) return denied;

  const v = validate(makeAiKeySchema(lang), input);
  if (!v.success) return v.result;
  const d = v.data;

  const data = {
    label: d.label,
    accountEmail: d.accountEmail || null,
    provider: d.provider,
    model: d.model || null,
    baseUrl: d.provider === "custom" ? d.baseUrl || null : null,
    purpose: d.purpose,
    priority: d.priority,
    enabled: d.enabled,
    rpmLimit: d.rpmLimit,
    rpdLimit: d.rpdLimit,
    tpmLimit: d.tpmLimit,
    tpdLimit: d.tpdLimit,
  };
  const secret = d.apiKey ? { encryptedKey: encryptApiKey(d.apiKey), keyHint: keyHintOf(d.apiKey) } : null;

  if (d.id) {
    const existing = await prisma.aiProviderKey.findUnique({
      where: { id: d.id },
      select: { provider: true, model: true, baseUrl: true },
    });
    if (!existing) return fail(bn ? "key টি পাওয়া যায়নি" : "Key not found");
    // The stored key belongs to the old provider.
    if (existing.provider !== d.provider && !secret) {
      return fail(bn ? "প্রোভাইডার বদলালে নতুন প্রোভাইডারের API key দিতে হবে" : "Changing the provider needs that provider's API key");
    }
    // A new key, provider, model or URL is worth a fresh start; a new name or priority is not.
    const fresh =
      Boolean(secret) || existing.provider !== data.provider || existing.model !== data.model || existing.baseUrl !== data.baseUrl;
    await prisma.aiProviderKey.update({
      where: { id: d.id },
      data: { ...data, ...(secret ?? {}), ...(fresh ? { status: "ACTIVE", limitedUntil: null, lastError: null, lastErrorAt: null } : {}) },
    });
  } else {
    if (!secret) return fail(bn ? "API key দিন" : "API key is required");
    await prisma.aiProviderKey.create({ data: { ...data, ...secret } });
  }

  done();
  return { ok: true, message: d.id ? (bn ? "key আপডেট হয়েছে" : "Key updated") : bn ? "নতুন key যোগ হয়েছে" : "Key added" };
}

export async function toggleAiKeyAction(input: unknown): Promise<ActionResult> {
  const { admin, bn, denied } = await guard();
  if (!admin) return denied;
  const v = validate(z.object({ id: idSchema, enabled: z.boolean() }), input);
  if (!v.success) return v.result;
  const res = await prisma.aiProviderKey.updateMany({ where: { id: v.data.id }, data: { enabled: v.data.enabled } });
  if (res.count === 0) return fail(bn ? "key টি পাওয়া যায়নি" : "Key not found");
  done();
  return {
    ok: true,
    message: v.data.enabled ? (bn ? "key চালু করা হয়েছে" : "Key turned on") : bn ? "key বন্ধ করা হয়েছে" : "Key turned off",
  };
}

export async function deleteAiKeyAction(id: unknown): Promise<ActionResult> {
  const { admin, bn, denied } = await guard();
  if (!admin) return denied;
  const v = validate(idSchema, id);
  if (!v.success) return v.result;
  const res = await prisma.aiProviderKey.deleteMany({ where: { id: v.data } });
  if (res.count === 0) return fail(bn ? "key টি পাওয়া যায়নি" : "Key not found");
  done();
  return { ok: true, message: bn ? "key মুছে ফেলা হয়েছে" : "Key deleted" };
}

/** Marks a resting key active again without waiting for its limit to pass. */
export async function resetAiKeyAction(id: unknown): Promise<ActionResult> {
  const { admin, bn, denied } = await guard();
  if (!admin) return denied;
  if (id === "env:gemini" || id === "env:openai") {
    resetEnvKeyState(id === "env:gemini" ? "gemini" : "openai");
    done();
    return { ok: true, message: bn ? ".env key আবার চালু করা হয়েছে" : ".env key reset" };
  }
  const v = validate(idSchema, id);
  if (!v.success) return v.result;
  const res = await prisma.aiProviderKey.updateMany({
    where: { id: v.data },
    data: { status: "ACTIVE", limitedUntil: null, lastError: null, lastErrorAt: null },
  });
  if (res.count === 0) return fail(bn ? "key টি পাওয়া যায়নি" : "Key not found");
  done();
  return { ok: true, message: bn ? "key আবার চালু করা হয়েছে" : "Key marked active" };
}

export async function testAiKeyAction(id: unknown): Promise<ActionResult> {
  const { admin, bn, denied } = await guard();
  if (!admin) return denied;
  const v = validate(idSchema, id);
  if (!v.success) return v.result;
  const res = await testAiKey(v.data);
  done();
  return res.ok
    ? { ok: true, message: bn ? `key কাজ করছে (${res.message})` : `Key works (${res.message})` }
    : fail(bn ? `key কাজ করছে না: ${res.message}` : `Key failed: ${res.message}`);
}

/** The models a key can use, for the model picker in the key form. */
export async function listAiModelsAction(input: unknown): Promise<ActionResult<{ models: string[] }>> {
  const { admin, bn, denied } = await guard();
  if (!admin) return denied;
  const v = validate(
    z.object({
      provider: z.enum(AI_PROVIDER_IDS),
      apiKey: z.string().trim().max(500).optional(),
      id: idSchema.optional(),
      baseUrl: z
        .string()
        .trim()
        .max(300)
        .refine((v) => v === "" || /^https:\/\/[^\s]+$/i.test(v), "https:// only")
        .optional(),
    }),
    input,
  );
  if (!v.success) return v.result;
  const res = await listProviderModels(v.data);
  if (res.ok) return { ok: true, data: { models: res.models } };
  if (res.message === "NO_KEY") return fail(bn ? "মডেলের লিস্ট আনতে আগে API key দিন" : "Enter the API key first to load its models");
  if (res.message === "NO_BASE_URL") return fail(bn ? "আগে Base URL দিন" : "Enter the base URL first");
  if (res.message === "INVALID_KEY") return fail(bn ? "এই key দিয়ে মডেল আনা গেল না: key টি সঠিক নয়" : "Could not load models: the key was rejected");
  return fail(bn ? `মডেলের লিস্ট আনা গেল না: ${res.message}` : `Could not load models: ${res.message}`);
}
