import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getActiveWorkspaceIdForUser, getCurrentUser } from "@/lib/auth";
import { deleteCloudinaryImageByUrl, uploadToCloudinary } from "@/lib/cloudinary";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const kindSchema = z
  .enum(["product", "workspace", "avatar", "chat_image", "chat_audio", "announcement", "creator_image", "creator_doc"])
  .default("product");
const deleteBodySchema = z.object({ url: z.string().url() });

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart form data" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof Blob)) {
    return NextResponse.json({ error: "Missing image file" }, { status: 400 });
  }

  const parsedKind = kindSchema.safeParse(formData.get("kind") ?? "product");
  if (!parsedKind.success) {
    return NextResponse.json({ error: "Invalid upload kind" }, { status: 400 });
  }
  const kind = parsedKind.data;

  const wsId = await getActiveWorkspaceIdForUser(user.id);
  if (
    (kind === "product" ||
      kind === "workspace" ||
      kind === "chat_image" ||
      kind === "chat_audio" ||
      kind === "creator_image" ||
      kind === "creator_doc") &&
    !wsId
  ) {
    return NextResponse.json({ error: "No active workspace" }, { status: 403 });
  }

  let scopeId = kind === "announcement" ? "platform" : `user-${user.id}`;
  let orgName = kind === "announcement" ? "announcement" : user.name;
  if (wsId && kind !== "announcement") {
    const ws = await prisma.workspace.findUnique({ where: { id: wsId }, select: { slug: true, name: true } });
    const safeSlug = ws?.slug.replace(/[^a-zA-Z0-9_-]/g, "") || wsId;
    scopeId = safeSlug;
    if (ws?.name) orgName = ws.name;
  }

  const nameHintRaw = formData.get("nameHint");
  const nameHint = typeof nameHintRaw === "string" && nameHintRaw.trim() ? nameHintRaw.trim() : undefined;

  const replaceUrlRaw = formData.get("replaceUrl");
  const replaceUrl = typeof replaceUrlRaw === "string" && replaceUrlRaw.trim() ? replaceUrlRaw.trim() : null;

  try {
    const filename = file instanceof File && file.name ? file.name : "image.png";
    const uploaded = await uploadToCloudinary({ file, filename, kind, scopeId, nameHint, orgName });

    // If replacing an unsaved newly-uploaded image, clean up the previous one immediately.
    if (replaceUrl && replaceUrl !== uploaded.url) {
      await deleteCloudinaryImageByUrl(replaceUrl);
    }

    return NextResponse.json(uploaded);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = deleteBodySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid URL" }, { status: 400 });

  await deleteCloudinaryImageByUrl(parsed.data.url);
  return NextResponse.json({ ok: true });
}
