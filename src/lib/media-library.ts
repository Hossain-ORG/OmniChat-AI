import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

/**
 * Super-admin media library: every file in our Cloudinary account, and where each one is used.
 *
 * "Used" is decided by scanning the whole database, not a fixed list of fields: every text, JSON
 * and array column of every table is searched for Cloudinary URLs, plus the server's env values.
 * A file whose public id appears in any of them is in use and can never be deleted from here.
 */

export type MediaResourceType = "image" | "video" | "raw";

export interface CloudinaryAsset {
  publicId: string;
  resourceType: MediaResourceType;
  format: string | null;
  bytes: number;
  width: number | null;
  height: number | null;
  createdAt: string;
  url: string;
  folder: string;
}

export interface MediaUsage {
  table: string;
  column: string;
  rowId: string | null;
  workspaceId: string | null;
}

export interface MediaItem extends CloudinaryAsset {
  usages: MediaUsage[];
  /** Workspace the file belongs to: from where it is used, else from its upload folder. */
  workspaceId: string | null;
  /** Uploaded less than PROTECT_NEW_MS ago: may still sit in an unsaved form, so it cannot be deleted. */
  isNew: boolean;
}

/** Files younger than this are never deletable: the merchant may not have pressed Save yet. */
export const PROTECT_NEW_MS = 24 * 60 * 60 * 1000;

const RESOURCE_TYPES: MediaResourceType[] = ["image", "video", "raw"];
const LIST_CACHE_MS = 10 * 60 * 1000;

/** Page views reuse the database scan briefly so filtering and paging stay fast; deletes always rescan. */
const USAGE_CACHE_MS = 60 * 1000;

type FoundUsage = MediaUsage & { url: string };

/**
 * Kept on globalThis, not in module variables: Next.js can load this module twice (once for the page,
 * once for server actions). With module variables a delete cleared only the action's copy, and the
 * page kept showing deleted files from its own copy for up to 10 minutes.
 */
interface MediaCacheState {
  list: { at: number; assets: CloudinaryAsset[] } | null;
  listInFlight: Promise<CloudinaryAsset[]> | null;
  usage: { at: number; usages: FoundUsage[] } | null;
  usageInFlight: Promise<FoundUsage[]> | null;
}
const cacheHost = globalThis as typeof globalThis & { __mediaLibraryCache?: MediaCacheState };
const cache: MediaCacheState = (cacheHost.__mediaLibraryCache ??= { list: null, listInFlight: null, usage: null, usageInFlight: null });

function credentials() {
  const cloudName = env.cloudinaryCloudName;
  const apiKey = env.cloudinaryApiKey;
  const apiSecret = env.cloudinaryApiSecret;
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, auth: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}` };
}

export function isCloudinaryConfigured(): boolean {
  return credentials() !== null;
}

async function listType(resourceType: MediaResourceType): Promise<CloudinaryAsset[]> {
  const creds = credentials();
  if (!creds) return [];
  const out: CloudinaryAsset[] = [];
  let cursor: string | undefined;
  // Hard stop at 40 pages (20,000 files per type) so a runaway account can't loop forever.
  for (let i = 0; i < 40; i++) {
    const qs = new URLSearchParams({ type: "upload", max_results: "500" });
    if (cursor) qs.set("next_cursor", cursor);
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${creds.cloudName}/resources/${resourceType}?${qs}`,
      { headers: { Authorization: creds.auth }, cache: "no-store", signal: AbortSignal.timeout(20_000) },
    );
    const body = (await res.json().catch(() => ({}))) as {
      resources?: Array<{
        public_id: string;
        format?: string;
        bytes?: number;
        width?: number;
        height?: number;
        created_at: string;
        secure_url: string;
        folder?: string;
        asset_folder?: string;
      }>;
      next_cursor?: string;
      error?: { message?: string };
    };
    if (!res.ok) throw new Error(body.error?.message ?? `Cloudinary list failed (${res.status})`);
    for (const r of body.resources ?? []) {
      const slash = r.public_id.lastIndexOf("/");
      out.push({
        publicId: r.public_id,
        resourceType,
        format: r.format ?? null,
        bytes: r.bytes ?? 0,
        width: r.width ?? null,
        height: r.height ?? null,
        createdAt: r.created_at,
        url: r.secure_url,
        folder: r.asset_folder ?? r.folder ?? (slash > 0 ? r.public_id.slice(0, slash) : ""),
      });
    }
    cursor = body.next_cursor;
    if (!cursor) break;
  }
  return out;
}

/** All files in the Cloudinary account. Cached for 10 minutes (the Admin API is rate limited). */
export async function listCloudinaryAssets({ fresh = false } = {}): Promise<CloudinaryAsset[]> {
  if (!fresh && cache.list && Date.now() - cache.list.at < LIST_CACHE_MS) return cache.list.assets;
  if (!fresh && cache.listInFlight) return cache.listInFlight;
  const run = (async () => {
    const lists = await Promise.all(RESOURCE_TYPES.map(listType));
    const assets = lists.flat().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    cache.list = { at: Date.now(), assets };
    return assets;
  })();
  if (!fresh) {
    cache.listInFlight = run;
    run.finally(() => {
      if (cache.listInFlight === run) cache.listInFlight = null;
    }).catch(() => {});
  }
  return run;
}

export function clearMediaListCache() {
  cache.list = null;
  cache.listInFlight = null;
  cache.usage = null;
  cache.usageInFlight = null;
}

/** Drop deleted files from the cached list right away (no need to re-read the whole account). */
function forgetDeletedAssets(publicIds: string[]) {
  if (!cache.list || publicIds.length === 0) return;
  const gone = new Set(publicIds);
  cache.list = { ...cache.list, assets: cache.list.assets.filter((a) => !gone.has(a.publicId)) };
}

/** scanMediaUsage, reused for USAGE_CACHE_MS unless `fresh` (always fresh before a delete). */
async function getMediaUsage({ fresh = false } = {}): Promise<FoundUsage[]> {
  if (!fresh && cache.usage && Date.now() - cache.usage.at < USAGE_CACHE_MS) return cache.usage.usages;
  if (!fresh && cache.usageInFlight) return cache.usageInFlight;
  const run = scanMediaUsage().then((usages) => {
    cache.usage = { at: Date.now(), usages };
    return usages;
  });
  if (!fresh) {
    cache.usageInFlight = run;
    run.finally(() => {
      if (cache.usageInFlight === run) cache.usageInFlight = null;
    }).catch(() => {});
  }
  return run;
}

/**
 * Deliberately loose: no protocol, and commas/backslashes/percent-escapes allowed, so transformation
 * URLs (`c_limit,w_1200`), JSON-escaped (`\\/`) and URL-encoded (`%2F`) links are all caught.
 * A false match only makes a file look "used", which is the safe direction.
 */
const URL_PATTERN_SQL = `res\\.cloudinary\\.com[^"''\\s<>]*`;
const URL_PATTERN_JS = /res\.cloudinary\.com[^"'\s<>]*/g;

function normalizeFoundUrl(raw: string): string {
  let url = raw.replace(/\\/g, "");
  try {
    url = decodeURIComponent(url);
  } catch {
    // keep as-is
  }
  return url;
}

/**
 * Every Cloudinary URL stored anywhere in the database (all text/JSON/array columns of all tables),
 * with the table, column, row and workspace it was found in. Also scans the server's env values.
 */
export async function scanMediaUsage(): Promise<Array<MediaUsage & { url: string }>> {
  const allColumns = await prisma.$queryRaw<Array<{ table_name: string; column_name: string; data_type: string }>>`
    SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema = 'public'
  `;
  const textTypes = new Set(["text", "character varying", "json", "jsonb", "ARRAY"]);
  const columns = allColumns.filter((c) => !c.table_name.startsWith("_prisma") && textTypes.has(c.data_type));
  const columnSet = new Set(allColumns.map((c) => `${c.table_name}.${c.column_name}`));
  const has = (table: string, column: string) => columnSet.has(`${table}.${column}`);

  const byTable = new Map<string, string[]>();
  for (const c of columns) {
    const list = byTable.get(c.table_name) ?? [];
    list.push(c.column_name);
    byTable.set(c.table_name, list);
  }

  const q = (ident: string) => `"${ident.replace(/"/g, '""')}"`;
  const results: Array<MediaUsage & { url: string }> = [];

  const scanTable = async ([table, cols]: [string, string[]]) => {
    const t = q(table);
    const idExpr = has(table, "id") ? `t."id"::text` : "NULL";
    let wsExpr = "NULL";
    if (table === "Workspace") wsExpr = `t."id"`;
    else if (has(table, "workspaceId")) wsExpr = `t."workspaceId"`;
    else if (has(table, "conversationId")) wsExpr = `(SELECT c."workspaceId" FROM "Conversation" c WHERE c."id" = t."conversationId")`;
    else if (has(table, "threadId")) wsExpr = `(SELECT s."workspaceId" FROM "SupportThread" s WHERE s."id" = t."threadId")`;
    else if (has(table, "orderId")) wsExpr = `(SELECT o."workspaceId" FROM "Order" o WHERE o."id" = t."orderId")`;
    else if (table === "User") wsExpr = `(SELECT m."workspaceId" FROM "Membership" m WHERE m."userId" = t."id" ORDER BY m."createdAt" LIMIT 1)`;

    const values = cols.map((c) => `('${c.replace(/'/g, "''")}', t.${q(c)}::text)`).join(", ");
    const sql = `
      SELECT ${idExpr} AS row_id, ${wsExpr} AS workspace_id, x.col AS column_name, m[1] AS url
      FROM ${t} t
      CROSS JOIN LATERAL (VALUES ${values}) AS x(col, val)
      CROSS JOIN LATERAL regexp_matches(x.val, '(${URL_PATTERN_SQL})', 'g') AS m
      WHERE x.val LIKE '%res.cloudinary.com%'
    `;
    const rows = await prisma.$queryRawUnsafe<Array<{ row_id: string | null; workspace_id: string | null; column_name: string; url: string }>>(sql);
    for (const r of rows) {
      results.push({ url: normalizeFoundUrl(r.url), table, column: r.column_name, rowId: r.row_id, workspaceId: r.workspace_id });
    }
  };

  // A few tables at a time: much faster than one by one, without taking the whole connection pool.
  const tables = [...byTable];
  for (let i = 0; i < tables.length; i += 4) {
    await Promise.all(tables.slice(i, i + 4).map(scanTable));
  }

  // Env values (e.g. a platform logo set by URL) count as used too.
  for (const [key, value] of Object.entries(process.env)) {
    if (!value || !value.includes("res.cloudinary.com")) continue;
    for (const m of value.matchAll(URL_PATTERN_JS)) {
      results.push({ url: normalizeFoundUrl(m[0]), table: "ENV", column: key, rowId: null, workspaceId: null });
    }
  }
  return results;
}

/**
 * Does this URL point at this file? Matches `/<publicId>` followed by an extension, query, or the end,
 * so it holds whatever transformation or version segment the URL carries. Errs on the side of "used".
 */
function urlMatchesAsset(url: string, publicId: string): boolean {
  let from = 0;
  const needle = `/${publicId}`;
  for (;;) {
    const idx = url.indexOf(needle, from);
    if (idx === -1) return false;
    const next = url[idx + needle.length];
    if (next === undefined || next === "." || next === "?" || next === "#") return true;
    from = idx + 1;
  }
}

export function usagesForAsset(asset: Pick<CloudinaryAsset, "publicId">, usages: Array<MediaUsage & { url: string }>): MediaUsage[] {
  const seen = new Set<string>();
  const out: MediaUsage[] = [];
  for (const u of usages) {
    if (!urlMatchesAsset(u.url, asset.publicId)) continue;
    const key = `${u.table}|${u.column}|${u.rowId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ table: u.table, column: u.column, rowId: u.rowId, workspaceId: u.workspaceId });
  }
  return out;
}

/** Upload folders are `omnichat/<workspace-slug>/<kind>`; `user-<id>` and `platform` are not workspaces. */
export function folderScope(publicIdOrFolder: string): string | null {
  const parts = publicIdOrFolder.split("/");
  if (parts[0] !== "omnichat" || !parts[1]) return null;
  return parts[1];
}

export async function buildMediaLibrary({ fresh = false } = {}): Promise<MediaItem[]> {
  const [assets, usages] = await Promise.all([listCloudinaryAssets({ fresh }), getMediaUsage({ fresh })]);
  const workspaces = await prisma.workspace.findMany({ select: { id: true, slug: true } });
  const wsBySlug = new Map(workspaces.map((w) => [w.slug.replace(/[^a-zA-Z0-9_-]/g, ""), w.id]));
  const now = Date.now();

  return assets.map((a) => {
    const used = usagesForAsset(a, usages);
    const scope = folderScope(a.folder || a.publicId) ?? folderScope(a.publicId);
    return {
      ...a,
      usages: used,
      workspaceId: used.find((u) => u.workspaceId)?.workspaceId ?? (scope ? wsBySlug.get(scope) ?? null : null),
      isNew: now - new Date(a.createdAt).getTime() < PROTECT_NEW_MS,
    };
  });
}

export async function deleteCloudinaryAssets(items: Array<{ publicId: string; resourceType: MediaResourceType }>): Promise<string[]> {
  const creds = credentials();
  if (!creds) throw new Error("Cloudinary is not configured");
  const deleted: string[] = [];
  for (const type of RESOURCE_TYPES) {
    const ids = items.filter((i) => i.resourceType === type).map((i) => i.publicId);
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      const qs = new URLSearchParams({ invalidate: "true" });
      for (const id of chunk) qs.append("public_ids[]", id);
      const res = await fetch(`https://api.cloudinary.com/v1_1/${creds.cloudName}/resources/${type}/upload?${qs}`, {
        method: "DELETE",
        headers: { Authorization: creds.auth },
        signal: AbortSignal.timeout(30_000),
      });
      const body = (await res.json().catch(() => ({}))) as { deleted?: Record<string, string>; error?: { message?: string } };
      if (!res.ok) throw new Error(body.error?.message ?? `Cloudinary delete failed (${res.status})`);
      for (const [id, status] of Object.entries(body.deleted ?? {})) {
        if (status === "deleted" || status === "not_found") deleted.push(id);
      }
    }
  }
  // The delete re-read the whole account a moment ago (fresh list): keep that list minus what was deleted,
  // so the page shows the result at once. Cloudinary's list API can still return just-deleted files briefly.
  forgetDeletedAssets(deleted);
  cache.usage = null;
  return deleted;
}
