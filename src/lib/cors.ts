import { NextResponse } from "next/server";

/**
 * The widget API is called from arbitrary merchant websites, so it allows any origin.
 * It never uses cookies; access is scoped by the workspace public key + visitor id.
 */
export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

export function corsJson(body: unknown, init?: { status?: number; headers?: Record<string, string> }): NextResponse {
  return NextResponse.json(body, { status: init?.status ?? 200, headers: { ...CORS_HEADERS, ...init?.headers } });
}

export function corsPreflight(): NextResponse {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
