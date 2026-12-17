import { NextResponse, after, type NextRequest } from "next/server";
import { getApiMember } from "@/lib/auth";
import { notifyPaymentResult, reconcileOrder } from "@/lib/credit-orders";
import { hasModule } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The return page asks this about its order. The answer comes from our database, after a gateway check. */
export async function GET(req: NextRequest) {
  const member = await getApiMember();
  if (!member) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModule(member.access, "billing")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const where = { id: req.nextUrl.searchParams.get("orderId") ?? "", workspaceId: member.workspaceId };
  let order = await prisma.creditOrder.findFirst({ where });
  if (!order) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (order.status === "PENDING" && order.paymentIds.length > 0) {
    const limit = await rateLimit(`rfcpay-status:${member.workspaceId}`, 40, 60_000, { local: true });
    if (limit.allowed) {
      const results = await reconcileOrder(order);
      for (const r of results) after(() => notifyPaymentResult(r));
      if (results.length > 0) order = (await prisma.creditOrder.findFirst({ where })) ?? order;
    }
  }

  const state = order.status === "PAID" ? "paid" : order.flaggedPaymentIds.length > 0 ? "review" : "pending";
  return NextResponse.json({ state }, { headers: { "Cache-Control": "no-store" } });
}
