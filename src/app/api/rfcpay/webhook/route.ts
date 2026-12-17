import { NextResponse, after, type NextRequest } from "next/server";
import { handleRfcpayWebhook, notifyPaymentResult } from "@/lib/credit-orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public: RFC Pay proves itself with the HMAC signature over the raw body, not with a login. */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const { status, message, result } = await handleRfcpayWebhook(rawBody, {
    timestamp: req.headers.get("x-timestamp"),
    signature: req.headers.get("x-signature"),
  });
  if (result) after(() => notifyPaymentResult(result));
  return NextResponse.json({ ok: status === 200, message }, { status });
}
