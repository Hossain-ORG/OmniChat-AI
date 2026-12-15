"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireModuleAction } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { generateWorkspaceApiKey } from "@/lib/api-keys";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { getLang } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { idSchema } from "@/lib/validations/common";

const createKeySchema = z.object({
  name: z.string().trim().min(2, "Key name must be at least 2 characters").max(60, "Max 60 characters"),
});

export async function createWorkspaceApiKeyAction(
  input: unknown,
): Promise<ActionResult<{ id: string; name: string; keyPrefix: string; rawKey: string }>> {
  const [guard, lang] = await Promise.all([requireModuleAction("developer"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";

  if (workspace.businessType === "CONTENT_CREATOR") {
    return fail(bn ? "কনটেন্ট ক্রিয়েটর প্রোফাইলে ক্যাটালগ API প্রযোজ্য নয়।" : "Catalog API is only available for business profiles.");
  }

  const v = validate(createKeySchema, input);
  if (!v.success) return v.result;

  const activeCount = await prisma.workspaceApiKey.count({
    where: { workspaceId: workspace.id, revokedAt: null },
  });
  if (activeCount >= 5) {
    return fail(bn ? "সর্বোচ্চ ৫টি সক্রিয় API Key রাখা যাবে।" : "Maximum 5 active API keys allowed.");
  }

  const { rawKey, keyPrefix, keyHash } = generateWorkspaceApiKey();
  const created = await prisma.workspaceApiKey.create({
    data: {
      workspaceId: workspace.id,
      name: v.data.name,
      keyPrefix,
      keyHash,
    },
    select: { id: true, name: true, keyPrefix: true },
  });

  revalidatePath("/dashboard/developer-api");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "apikey.create", summary: created.name, targetType: "apikey", targetId: created.id });
  return {
    ok: true,
    message: bn ? "নতুন API Key তৈরি হয়েছে।" : "API key created.",
    data: { ...created, rawKey },
  };
}

export async function revokeWorkspaceApiKeyAction(id: string): Promise<ActionResult> {
  const [guard, lang] = await Promise.all([requireModuleAction("developer"), getLang()]);
  if (guard.denied) return guard.denied;
  const { workspace, user } = guard.ctx;
  const bn = lang === "bn";
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return fail(bn ? "অবৈধ আইডি।" : "Invalid ID.");

  const updated = await prisma.workspaceApiKey.updateMany({
    where: { id: parsed.data, workspaceId: workspace.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (updated.count === 0) {
    return fail(bn ? "API Key পাওয়া যায়নি বা আগেই বাতিল করা হয়েছে।" : "API key not found or already revoked.");
  }

  revalidatePath("/dashboard/developer-api");
  await logActivity({ workspaceId: workspace.id, actorUserId: user.id, action: "apikey.revoke", summary: parsed.data, targetType: "apikey", targetId: parsed.data });
  return { ok: true, message: bn ? "API Key বাতিল করা হয়েছে।" : "API key revoked." };
}
