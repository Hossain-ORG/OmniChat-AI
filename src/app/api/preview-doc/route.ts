import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { env } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rawUrl = req.nextUrl.searchParams.get("url")?.trim() ?? "";
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
  }

  if (parsed.protocol !== "https:" || parsed.hostname !== "res.cloudinary.com") {
    return NextResponse.json({ error: "Unsupported host" }, { status: 400 });
  }
  // Only proxy files from this platform's own Cloudinary account, not any account's.
  const cloudName = env.cloudinaryCloudName;
  if (!cloudName || !parsed.pathname.startsWith(`/${cloudName}/`)) {
    return NextResponse.json({ error: "Unsupported document" }, { status: 400 });
  }

  const upstream = await fetch(parsed.toString(), { redirect: "error", signal: AbortSignal.timeout(15_000) });
  if (!upstream.ok || !upstream.body) {
    return NextResponse.json(
      { error: `Could not load document (${upstream.status})` },
      { status: upstream.status || 502 },
    );
  }

  const isPdf = /\.pdf($|\?)/i.test(parsed.pathname);
  const contentType = isPdf
    ? "application/pdf"
    : upstream.headers.get("content-type") || "application/octet-stream";

  return new NextResponse(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": "inline",
      "Cache-Control": "private, max-age=300",
    },
  });
}
