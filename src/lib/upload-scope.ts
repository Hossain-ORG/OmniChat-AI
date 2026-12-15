import { canEditModule, type MemberAccess, type ModuleKey } from "@/lib/permissions";

/**
 * Who may delete an uploaded file. Uploads live at `omnichat/<scope>/<folder>/<name>` (see src/lib/cloudinary.ts):
 * scope is the workspace slug (letters, digits, _ and - only), `user-<id>` for users without a workspace,
 * or `platform` for announcements. Pure, so it can be unit tested.
 */

/** Same cleaning the upload route applies to the slug before it becomes the folder name. */
export function uploadScopeForSlug(slug: string): string {
  return slug.replace(/[^a-zA-Z0-9_-]/g, "");
}

const FOLDER_MODULES: Record<string, ModuleKey[] | null> = {
  products: ["products", "services"],
  logo: ["settings"],
  avatars: null,
  chat: ["inbox"],
  audio: ["inbox"],
  "creator-resources": ["creator"],
  "creator-docs": ["creator"],
};

export function canDeleteUpload(
  publicId: string | null,
  who: {
    userId: string;
    isSuperAdmin: boolean;
    /** Active workspace, when the user has one. */
    workspace?: { slug: string; access: MemberAccess } | null;
  },
): boolean {
  if (!publicId) return false;
  const parts = publicId.split("/");
  if (parts.length < 4 || parts[0] !== "omnichat" || parts.some((p) => p === "" || p === "." || p === "..")) return false;
  const [, scope, folder] = parts;

  if (scope === "platform") return who.isSuperAdmin;
  if (scope === `user-${who.userId}`) return true;
  if (!who.workspace) return false;
  if (scope !== uploadScopeForSlug(who.workspace.slug) || scope === "") return false;
  if (!(folder in FOLDER_MODULES)) return false;
  const need = FOLDER_MODULES[folder];
  return !need || need.some((m) => canEditModule(who.workspace!.access, m));
}
