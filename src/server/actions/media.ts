"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSuperAdminOrNull } from "@/lib/auth";
import { fail, validate, type ActionResult } from "@/lib/action-result";
import { localDigits } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";
import { buildMediaLibrary, clearMediaListCache, deleteCloudinaryAssets } from "@/lib/media-library";

const deleteSchema = z.object({
  items: z
    .array(z.object({ publicId: z.string().min(1).max(500), resourceType: z.enum(["image", "video", "raw"]) }))
    .min(1)
    .max(500),
});

/**
 * Delete unused media. The client's view is never trusted: the file list is re-read from Cloudinary
 * and the whole database is re-scanned right now, and anything in use (or uploaded in the last 24 h)
 * is skipped.
 */
export async function deleteMediaAction(input: unknown): Promise<ActionResult> {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  const bn = lang === "bn";
  if (!admin) return fail(bn ? "আপনার এই কাজটি করার অনুমতি নেই।" : "You don't have permission to do that.");
  const v = validate(deleteSchema, input);
  if (!v.success) return v.result;

  let library;
  try {
    library = await buildMediaLibrary({ fresh: true });
  } catch (error) {
    return fail(error instanceof Error ? error.message : bn ? "মিডিয়া তালিকা আনা যায়নি" : "Could not load media");
  }
  const byKey = new Map(library.map((i) => [`${i.resourceType}:${i.publicId}`, i]));

  const allowed: Array<{ publicId: string; resourceType: "image" | "video" | "raw" }> = [];
  let inUse = 0;
  let tooNew = 0;
  let missing = 0;
  for (const req of v.data.items) {
    const item = byKey.get(`${req.resourceType}:${req.publicId}`);
    if (!item) missing++;
    else if (item.usages.length > 0) inUse++;
    else if (item.isNew) tooNew++;
    else allowed.push(req);
  }

  let deleted = 0;
  if (allowed.length > 0) {
    try {
      deleted = (await deleteCloudinaryAssets(allowed)).length;
    } catch (error) {
      return fail(error instanceof Error ? error.message : bn ? "ডিলিট করা যায়নি" : "Delete failed");
    }
  }

  revalidatePath("/admin/media");
  const n = (x: number) => localDigits(x, lang);
  const skipped: string[] = [];
  if (inUse) skipped.push(bn ? `${n(inUse)}টি কোথাও ব্যবহার হচ্ছে` : `${inUse} in use`);
  if (tooNew) skipped.push(bn ? `${n(tooNew)}টি ২৪ ঘণ্টার কম পুরোনো` : `${tooNew} uploaded in the last 24 h`);
  if (missing) skipped.push(bn ? `${n(missing)}টি আগেই নেই` : `${missing} already gone`);

  if (deleted === 0) {
    return fail(
      bn
        ? `কিছুই ডিলিট হয়নি${skipped.length ? ` (${skipped.join(", ")})` : ""}`
        : `Nothing was deleted${skipped.length ? ` (${skipped.join(", ")})` : ""}`,
    );
  }
  return {
    ok: true,
    message: bn
      ? `${n(deleted)}টি ফাইল ডিলিট হয়েছে${skipped.length ? `। বাদ গেছে: ${skipped.join(", ")}` : ""}`
      : `${deleted} file(s) deleted${skipped.length ? `. Skipped: ${skipped.join(", ")}` : ""}`,
  };
}

/** Drop the cached Cloudinary list so the page re-reads it. */
export async function refreshMediaAction(): Promise<ActionResult> {
  const [admin, lang] = await Promise.all([getSuperAdminOrNull(), getLang()]);
  if (!admin) return fail(lang === "bn" ? "আপনার এই কাজটি করার অনুমতি নেই।" : "You don't have permission to do that.");
  clearMediaListCache();
  revalidatePath("/admin/media");
  return { ok: true, message: lang === "bn" ? "তালিকা রিফ্রেশ হয়েছে" : "List refreshed" };
}
