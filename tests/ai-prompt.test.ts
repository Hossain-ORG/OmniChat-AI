import { test } from "node:test";
import assert from "node:assert/strict";
import type { Workspace } from "@prisma/client";
import { buildSystemPrompt, currentDateLine, leaksOutOfScope } from "../src/lib/ai-engine";

function ws(businessType: Workspace["businessType"], extra: Partial<Workspace> = {}): Workspace {
  return {
    id: "ws1",
    name: "Test Shop",
    businessType,
    currency: "BDT",
    language: "AUTO",
    customerTone: "FRIENDLY",
    businessDescription: null,
    deliveryChargeInsideDhaka: 60,
    deliveryChargeOutsideDhaka: 120,
    deliveryTimeInsideDhaka: "1-2 days",
    deliveryTimeOutsideDhaka: "3-5 days",
    serviceMode: null,
    serviceArea: null,
    serviceHours: null,
    serviceOffDays: [],
    paymentPolicy: null,
    returnPolicy: null,
    supportPhone: null,
    fallbackMessage: null,
    aiInstructions: null,
    ...extra,
  } as unknown as Workspace;
}

const base = { products: [], services: [], channelType: "MESSENGER" as const, customerName: null, recentOrders: [] };
const NOW = new Date("2026-12-13T09:30:00Z"); // Sunday 15:30 in Dhaka

test("product store: order flow, no booking flow", () => {
  const p = buildSystemPrompt({ ...base, workspace: ws("PRODUCT_STORE"), now: NOW });
  assert.match(p, /PRODUCT ONLY/);
  assert.match(p, /createOrder/);
  assert.match(p, /Delivery charge inside Dhaka/);
  assert.doesNotMatch(p, /createBooking/);
});

test("service business: booking flow numbered 2, no delivery charges", () => {
  const p = buildSystemPrompt({ ...base, workspace: ws("SERVICE_BUSINESS", { serviceOffDays: ["Friday"] }), now: NOW });
  assert.match(p, /SERVICE ONLY/);
  assert.match(p, /\n2\. To book a service/);
  assert.doesNotMatch(p, /Delivery charge/);
  assert.doesNotMatch(p, /createOrder/);
  assert.match(p, /Weekly off days \(closed\): Friday/);
});

test("both: order and booking flows", () => {
  const p = buildSystemPrompt({ ...base, workspace: ws("BOTH"), now: NOW });
  assert.match(p, /HYBRID/);
  assert.match(p, /createOrder/);
  assert.match(p, /\n3\. To book a service/);
});

test("content creator: no sales framing, no order/booking/date", () => {
  const p = buildSystemPrompt({ ...base, workspace: ws("CONTENT_CREATOR"), now: NOW });
  assert.match(p, /chatting with a follower/);
  assert.doesNotMatch(p, /sales assistant/);
  assert.doesNotMatch(p, /createOrder|createBooking|Delivery charge|Current date/);
});

test("non-creator prompts end with today's Bangladesh date", () => {
  assert.match(currentDateLine(NOW), /Sunday, 13 December 2026, 3:30 PM/);
  const p = buildSystemPrompt({ ...base, workspace: ws("SERVICE_BUSINESS"), now: NOW });
  assert.ok(p.trimEnd().endsWith("weekly off days."));
});

test("scope guard: blocks foreign terms, but not the owner's own wording or a fresh order/booking", () => {
  const re = /(ডেলিভারি চার্জ|ক্যাশ অন ডেলিভারি)/gi;
  const none = { createdOrderIds: [], createdBookingCount: 0 };
  const reply = "ডেলিভারি চার্জ ৬০ টাকা";
  assert.equal(leaksOutOfScope(reply, re, { ...none, workspace: ws("SERVICE_BUSINESS") }), true);
  assert.equal(
    leaksOutOfScope(reply, re, { ...none, workspace: ws("SERVICE_BUSINESS", { aiInstructions: "হোম সার্ভিসে ডেলিভারি চার্জ ৬০ টাকা" }) }),
    false,
  );
  assert.equal(leaksOutOfScope(reply, re, { createdOrderIds: [], createdBookingCount: 1, workspace: ws("SERVICE_BUSINESS") }), false);

  const creatorRe = /(৳\s*[0-9০-৯])/gi;
  assert.equal(leaksOutOfScope("কোর্স ফি ৳500", creatorRe, { ...none, workspace: ws("CONTENT_CREATOR") }), true);
  assert.equal(
    leaksOutOfScope("কোর্স ফি ৳500", creatorRe, { ...none, workspace: ws("CONTENT_CREATOR", { aiInstructions: "Course fee ৳500" }) }),
    false,
  );
});

function product(i: number, extra: Record<string, unknown> = {}) {
  return {
    id: `p${i}`,
    title: `Shirt ${i}`,
    price: 500 + i,
    stock: 5,
    category: null,
    variants: "M | L",
    variantStocks: null,
    imageUrl: null,
    images: null,
    description: "Long fabric description ".repeat(10),
    ...extra,
  } as never;
}

test("small catalogs keep full details; large ones go compact with a searchCatalog note", () => {
  const small = buildSystemPrompt({ ...base, workspace: ws("PRODUCT_STORE"), products: [product(1)], now: NOW });
  assert.match(small, /details: Long fabric description/);
  assert.doesNotMatch(small, /catalog is compact/);

  const many = Array.from({ length: 40 }, (_, i) => product(i));
  const big = buildSystemPrompt({ ...base, workspace: ws("PRODUCT_STORE"), products: many, now: NOW });
  assert.doesNotMatch(big, /Long fabric description/);
  assert.match(big, /catalog is compact/);
  assert.match(big, /id: p39 \| Shirt 39/);
  assert.ok(big.length < small.length * 40 / 3, "compact catalog should be much smaller");
});

test("a focused (tapped) item is listed with full details even in a compact catalog", () => {
  const many = Array.from({ length: 40 }, (_, i) => product(i));
  const p = buildSystemPrompt({
    ...base,
    workspace: ws("PRODUCT_STORE"),
    products: many,
    focusedItems: { products: [many[3]], services: [] },
    now: NOW,
  });
  assert.match(p, /Item the customer is asking about[\s\S]*Shirt 3[\s\S]*details: Long fabric/);
});

test("per-customer parts sit after the static part (stable, cacheable prefix)", () => {
  const a = buildSystemPrompt({ ...base, workspace: ws("PRODUCT_STORE"), customerName: "Md Rakib", now: NOW });
  const b = buildSystemPrompt({ ...base, workspace: ws("PRODUCT_STORE"), customerName: "Nusrat Jahan", shouldWelcome: false, now: NOW });
  const cut = a.indexOf("## CURRENT CONVERSATION");
  assert.ok(cut > 0);
  assert.equal(a.slice(0, cut), b.slice(0, cut));
});
