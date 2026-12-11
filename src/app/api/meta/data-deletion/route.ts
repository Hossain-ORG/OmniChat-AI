import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, "base64");
}

function parseSignedRequest(signedRequest: string, appSecret: string): { user_id?: string } | null {
  const parts = signedRequest.split(".");
  if (parts.length !== 2) return null;
  const [encodedSig, encodedPayload] = parts;
  if (!encodedSig || !encodedPayload) return null;

  const sig = base64UrlDecode(encodedSig);
  const expectedSig = createHmac("sha256", appSecret).update(encodedPayload).digest();
  if (sig.length !== expectedSig.length || !timingSafeEqual(sig, expectedSig)) {
    return null;
  }

  try {
    return JSON.parse(base64UrlDecode(encodedPayload).toString("utf8")) as { user_id?: string };
  } catch {
    return null;
  }
}

/**
 * Meta User Data Deletion Callback URL.
 * Register in Meta Developer Dashboard -> App Settings -> Basic -> User Data Deletion.
 */
export async function POST(req: NextRequest) {
  const appSecret = env.metaAppSecret;
  if (!appSecret) {
    return NextResponse.json({ error: "Meta app secret not configured" }, { status: 500 });
  }

  let signedRequest: string | null = null;
  const contentType = req.headers.get("content-type") ?? "";
  try {
    if (contentType.includes("application/json")) {
      const json = (await req.json()) as { signed_request?: unknown };
      if (typeof json.signed_request === "string") signedRequest = json.signed_request;
    } else {
      const formData = await req.formData();
      const raw = formData.get("signed_request");
      if (typeof raw === "string") signedRequest = raw;
    }
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!signedRequest) {
    return NextResponse.json({ error: "Missing signed_request" }, { status: 400 });
  }

  const payload = parseSignedRequest(signedRequest, appSecret);
  if (!payload) {
    return NextResponse.json({ error: "Invalid signed_request signature" }, { status: 400 });
  }

  if (payload.user_id) {
    await prisma.conversation.deleteMany({
      where: { externalUserId: payload.user_id },
    });
  }

  const confirmationCode = `del_${randomBytes(6).toString("hex")}`;
  return NextResponse.json({
    url: `${env.appUrl}/privacy`,
    confirmation_code: confirmationCode,
  });
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    policyUrl: `${env.appUrl}/privacy`,
    termsUrl: `${env.appUrl}/terms`,
  });
}
