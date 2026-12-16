import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { runRenewalReminders } from "@/lib/finance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Hourly job (deploy/README.md): renewal alerts 7 days and 1 day before, to the admin bell. */
export async function POST(req: NextRequest) {
  const secret = env.cronSecret;
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const ok = Boolean(secret) && given.length === secret!.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret!));
  if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sent = await runRenewalReminders();
  return NextResponse.json({ ok: true, sent });
}
