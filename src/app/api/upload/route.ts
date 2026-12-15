import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getApiMember, getCurrentUser, isSuperAdmin } from "@/lib/auth";
import { canDeleteUpload, uploadScopeForSlug } from "@/lib/upload-scope";
import { canEditModule, type ModuleKey } from "@/lib/permissions";
import { deleteCloudinaryImageByUrl, extractCloudinaryPublicId, uploadToCloudinary } from "@/lib/cloudinary";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const kindSchema = z
  .enum(["product", "workspace", "avatar", "chat_image", "chat_audio", "announcement", "creator_image", "creator_doc"])
  .default("product");
/** Module a member needs for each upload kind (null: any signed-in user). Product images are also used by services. */
const KIND_MODULES: Record<z.infer<typeof kindSchema>, ModuleKey[] | null> = {
  product: ["products", "services"],
  workspace: ["settings"],
  avatar: null,
  chat_image: ["inbox"],
  chat_audio: ["inbox"],
  announcement: null,
  creator_image: ["creator"],
  creator_doc: ["creator"],
};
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

  const member = await getApiMember();
  const wsId = member?.workspaceId ?? null;
  const needs = KIND_MODULES[kind];
  if (needs && member && !needs.some((m) => canEditModule(member.access, m))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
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
    const safeSlug = (ws && uploadScopeForSlug(ws.slug)) || wsId;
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

    // If replacing an unsaved newly-uploaded image, clean up the previous one immediately
    // (only a file this user may delete: never another business's).
    if (replaceUrl && replaceUrl !== uploaded.url && (await mayDelete(replaceUrl, user))) {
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
  if (!(await mayDelete(parsed.data.url, user))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await deleteCloudinaryImageByUrl(parsed.data.url);
  return NextResponse.json({ ok: true });
}

/** A user may delete only their own files, or their active business's files in modules they can use. */
async function mayDelete(url: string, user: { id: string; platformRole: "USER" | "SUPER_ADMIN" }): Promise<boolean> {
  const member = await getApiMember();
  const ws = member
    ? await prisma.workspace.findUnique({ where: { id: member.workspaceId }, select: { slug: true } })
    : null;
  return canDeleteUpload(extractCloudinaryPublicId(url), {
    userId: user.id,
    isSuperAdmin: isSuperAdmin(user),
    workspace: member && ws ? { slug: ws.slug, access: member.access } : null,
  });
}
