import { NextResponse } from "next/server";
import { refreshSession } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Keeps an active person signed in: renews the session cookie (see refreshSession). */
export async function POST() {
  const ok = await refreshSession();
  return NextResponse.json({ ok }, { status: ok ? 200 : 401, headers: { "Cache-Control": "no-store" } });
}
