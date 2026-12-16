import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { purgeExpiredAccounts } from "@/lib/account-deletion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Daily job (deploy/README.md): purge accounts deleted more than ACCOUNT_PURGE_DAYS ago. */
export async function POST(req: NextRequest) {
  const secret = env.cronSecret;
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const ok = Boolean(secret) && given.length === secret!.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret!));
  if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let purged = 0;
  // Batches of 50 until nothing is due (bounded so one call can't run forever).
  for (let i = 0; i < 20; i++) {
    const n = await purgeExpiredAccounts(50);
    purged += n;
    if (n < 50) break;
  }
  return NextResponse.json({ ok: true, purged });
}
