import { createHash, randomBytes } from "node:crypto";
import { env } from "@/lib/env";
import { slugify } from "@/lib/utils";

export type UploadKind =
  | "product"
  | "workspace"
  | "avatar"
  | "chat_image"
  | "chat_audio"
  | "announcement"
  | "creator_image"
  | "creator_doc";

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_CREATOR_DOC_BYTES = 5 * 1024 * 1024; // 5 MB

function signParams(params: Record<string, string>, apiSecret: string): string {
  const sorted = Object.keys(params)
    .filter((k) => params[k] !== "")
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(`${sorted}${apiSecret}`).digest("hex");
}

function getFolderAndTransform(kind: UploadKind, orgFolder: string): { folder: string; transformation: string } {
  switch (kind) {
    case "product":
      return { folder: `omnichat/${orgFolder}/products`, transformation: "c_limit,w_1200,h_1200,q_auto" };
    case "workspace":
      return { folder: `omnichat/${orgFolder}/logo`, transformation: "c_limit,w_512,h_512,q_auto" };
    case "avatar":
      return { folder: `omnichat/${orgFolder}/avatars`, transformation: "c_limit,w_512,h_512,q_auto" };
    case "chat_image":
      return { folder: `omnichat/${orgFolder}/chat`, transformation: "c_limit,w_1200,h_1200,q_auto" };
    case "chat_audio":
      return { folder: `omnichat/${orgFolder}/audio`, transformation: "br_32k" };
    case "announcement":
      return { folder: `omnichat/${orgFolder}/announcements`, transformation: "c_limit,w_1600,h_1600,q_auto" };
    case "creator_image":
      return { folder: `omnichat/${orgFolder}/creator-resources`, transformation: "c_limit,w_1200,h_1200,q_auto" };
    case "creator_doc":
      return { folder: `omnichat/${orgFolder}/creator-docs`, transformation: "" };
  }
}

/**
 * Upload any image file to Cloudinary, converting it automatically to optimized WebP.
 */
export async function uploadToCloudinary(params: {
  file: Blob;
  filename?: string;
  kind: UploadKind;
  scopeId: string;
  nameHint?: string;
  orgName?: string;
}): Promise<{ url: string; publicId: string }> {
  const cloudName = env.cloudinaryCloudName;
  const apiKey = env.cloudinaryApiKey;
  const apiSecret = env.cloudinaryApiSecret;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in .env.");
  }

  const { file, filename = "upload.png", kind, scopeId, nameHint, orgName } = params;
  const isAudio = kind === "chat_audio";
  const isCreatorDoc = kind === "creator_doc";
  const isAnnouncementDoc = kind === "announcement" && (!file.type || !file.type.startsWith("image/"));
  const isRawDoc = isAnnouncementDoc || isCreatorDoc;
  if (file.size === 0) throw new Error(isAudio ? "Audio file is empty" : "File is empty");
  if (isCreatorDoc) {
    if (file.size > MAX_CREATOR_DOC_BYTES) throw new Error("PDF / Document must be 5 MB or less");
    if (file.type && file.type.startsWith("image/")) {
      throw new Error("Please upload a PDF or document file (not an image)");
    }
  } else if (file.size > MAX_FILE_BYTES) {
    throw new Error("File must be under 10 MB");
  }
  if (isAudio) {
    if (file.type && !file.type.startsWith("audio/") && !file.type.startsWith("video/")) {
      throw new Error("Only audio files are supported");
    }
  } else if (kind !== "announcement" && !isCreatorDoc && file.type && !file.type.startsWith("image/")) {
    throw new Error("Only image files are supported");
  }

  const timestamp = String(Math.floor(Date.now() / 1000));
  const { folder, transformation } = getFolderAndTransform(kind, scopeId);
  const rawBase =
    kind === "product" || kind === "creator_image" || kind === "creator_doc"
      ? (nameHint?.trim() ? nameHint : orgName ?? scopeId)
      : (orgName ?? nameHint ?? scopeId);
  const baseSlug = slugify(rawBase) || (isAudio ? "voice" : isRawDoc ? "document" : "image");
  const uniqueCode = randomBytes(3).toString("hex");
  const rawExt = isRawDoc && filename.includes(".") ? `.${filename.split(".").pop()!.replace(/[^a-zA-Z0-9]/g, "")}` : "";
  const publicId = `${baseSlug}-${uniqueCode}${rawExt}`;
  const targetFormat = isAudio ? "mp3" : isRawDoc ? "" : "webp";
  const resourceType = isAudio ? "video" : isRawDoc ? "raw" : "image";
  const effectiveTransformation = isRawDoc ? "" : transformation;

  const signable: Record<string, string> = {
    folder,
    ...(targetFormat ? { format: targetFormat } : {}),
    public_id: publicId,
    timestamp,
    ...(effectiveTransformation ? { transformation: effectiveTransformation } : {}),
  };
  const signature = signParams(signable, apiSecret);

  const form = new FormData();
  form.append("file", file, filename);
  form.append("api_key", apiKey);
  form.append("timestamp", timestamp);
  form.append("folder", folder);
  if (targetFormat) form.append("format", targetFormat);
  form.append("public_id", publicId);
  if (effectiveTransformation) form.append("transformation", effectiveTransformation);
  form.append("signature", signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(30_000),
  });
  const body = (await res.json().catch(() => ({}))) as {
    secure_url?: string;
    public_id?: string;
    error?: { message?: string };
  };
  if (!res.ok || !body.secure_url || !body.public_id) {
    throw new Error(body.error?.message ?? `Cloudinary upload failed (${res.status})`);
  }
  return { url: body.secure_url, publicId: body.public_id };
}

/**
 * Extract the Cloudinary `public_id` from a `res.cloudinary.com/<cloud>/image/upload/...` URL
 * belonging to our configured cloud. Returns null for external URLs.
 */
export function extractCloudinaryPublicId(url: string | null | undefined): string | null {
  const cloudName = env.cloudinaryCloudName;
  if (!url || !cloudName) return null;
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== "res.cloudinary.com") return null;
    const prefix = `/${cloudName}/image/upload/`;
    const idx = parsed.pathname.indexOf(prefix);
    if (idx === -1) return null;
    let rest = parsed.pathname.slice(idx + prefix.length);
    // Strip optional transformation segments until version `v12345/` or folder path
    const versionMatch = rest.match(/(?:^|\/)v\d+\/(.+)$/);
    if (versionMatch) {
      rest = versionMatch[1];
    }
    // Strip file extension (e.g. .webp)
    return rest.replace(/\.[a-z0-9]+$/i, "") || null;
  } catch {
    return null;
  }
}

/**
 * Best-effort delete of an old Cloudinary image by URL. Never throws so DB mutations aren't blocked.
 */
export async function deleteCloudinaryImageByUrl(url: string | null | undefined): Promise<void> {
  const cloudName = env.cloudinaryCloudName;
  const apiKey = env.cloudinaryApiKey;
  const apiSecret = env.cloudinaryApiSecret;
  if (!cloudName || !apiKey || !apiSecret) return;

  const publicId = extractCloudinaryPublicId(url);
  if (!publicId) return;

  try {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = signParams({ invalidate: "true", public_id: publicId, timestamp }, apiSecret);

    const form = new FormData();
    form.append("public_id", publicId);
    form.append("timestamp", timestamp);
    form.append("invalidate", "true");
    form.append("api_key", apiKey);
    form.append("signature", signature);

    await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    console.warn("[cloudinary] Failed to delete old image:", publicId, error);
  }
}
