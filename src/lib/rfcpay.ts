import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { env } from "@/lib/env";
import type { CHECKOUT_METHODS } from "@/lib/validations/billing";

/**
 * Client for RFC Pay, our self-hosted bKash / Nagad / Rocket gateway. Server only: it uses the API key
 * and the webhook secret. What a payment unlocks is decided in src/lib/credit-orders.ts.
 */

export type RfcpayMethod = (typeof CHECKOUT_METHODS)[number];

/** The gateway may be asleep and needs up to a minute to wake up. */
const CREATE_TIMEOUT_MS = 60_000;
const STATUS_TIMEOUT_MS = 10_000;
/** Webhooks signed longer ago (or further in the future) than this are refused. */
const MAX_CLOCK_SKEW_SECONDS = 300;

/** unavailable = try again; invalid = the gateway refused the input; config = wrong/paused API key or missing env. */
export class RfcpayError extends Error {
  constructor(
    readonly kind: "unavailable" | "invalid" | "config",
    message: string,
    readonly fields: string[] = [],
  ) {
    super(message);
  }
}

const createdSchema = z.object({
  paymentId: z.string().min(1),
  orderId: z.string(),
  checkoutUrl: z.string().url().regex(/^https?:\/\//i),
});

const amountSchema = z.union([z.string(), z.number()]);

const statusSchema = z.object({
  paymentId: z.string().min(1),
  orderId: z.string(),
  status: z.enum(["pending", "paid", "expired"]),
  amount: amountSchema,
  method: z.string().nullish(),
  trxId: z.string().nullish(),
  paidAt: z.string().nullish(),
});
export type RfcpayStatus = z.infer<typeof statusSchema>;

async function call(path: string, init: RequestInit, timeoutMs: number): Promise<{ status: number; body: unknown }> {
  if (!env.rfcpayUrl) throw new RfcpayError("config", "RFCPAY_URL is not set");
  try {
    const res = await fetch(`${env.rfcpayUrl}${path}`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  } catch (error) {
    throw new RfcpayError("unavailable", `RFC Pay unreachable: ${error instanceof Error ? error.name : "error"}`);
  }
}

export async function createPayment(input: {
  orderId: string;
  amount: number;
  /** Optional: when left out, the customer picks the method and number on the checkout page. */
  method?: RfcpayMethod;
  /** 01XXXXXXXXX */
  senderNumber?: string;
  customerName?: string;
  returnUrl: string;
  theme: "light" | "dark";
  lang: "bn" | "en";
}): Promise<{ paymentId: string; checkoutUrl: string }> {
  if (!env.rfcpayApiKey) throw new RfcpayError("config", "RFCPAY_API_KEY is not set");
  const { status, body } = await call(
    "/api/payments/create",
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": env.rfcpayApiKey },
      body: JSON.stringify(input),
    },
    CREATE_TIMEOUT_MS,
  );
  if (status === 401) throw new RfcpayError("config", "RFC Pay refused the API key (wrong or paused)");
  if (status === 400) {
    const err = z.object({ error: z.string().catch(""), fieldErrors: z.record(z.unknown()).catch({}) }).safeParse(body);
    const fields = err.success ? Object.keys(err.data.fieldErrors) : [];
    throw new RfcpayError("invalid", `RFC Pay refused the input: ${err.success ? err.data.error : ""} ${fields.join(",")}`, fields);
  }
  const parsed = createdSchema.safeParse(body);
  if ((status !== 200 && status !== 201) || !parsed.success || parsed.data.orderId !== input.orderId) {
    throw new RfcpayError("unavailable", `RFC Pay answered ${status} with an unexpected body`);
  }
  return { paymentId: parsed.data.paymentId, checkoutUrl: parsed.data.checkoutUrl };
}

export async function getPaymentStatus(paymentId: string): Promise<RfcpayStatus> {
  const { status, body } = await call(`/api/payments/${encodeURIComponent(paymentId)}/status`, {}, STATUS_TIMEOUT_MS);
  const parsed = statusSchema.safeParse(body);
  if (status !== 200 || !parsed.success || parsed.data.paymentId !== paymentId) {
    throw new RfcpayError("unavailable", `RFC Pay status answered ${status}`);
  }
  return parsed.data;
}

/** True when `signature` is hex(HMAC_SHA256(secret, timestamp + "." + rawBody)) and the timestamp is fresh. */
export function verifyWebhook(
  rawBody: string,
  headers: { timestamp: string | null; signature: string | null },
  secret: string,
  nowMs = Date.now(),
): boolean {
  const { timestamp, signature } = headers;
  if (!timestamp || !signature || !/^\d{1,12}$/.test(timestamp)) return false;
  if (Math.abs(Math.floor(nowMs / 1000) - Number(timestamp)) > MAX_CLOCK_SKEW_SECONDS) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest();
  if (!/^[0-9a-f]+$/i.test(signature) || signature.length !== expected.length * 2) return false;
  return timingSafeEqual(Buffer.from(signature, "hex"), expected);
}

/** "500.00" → 50000. Whole paisa, so amounts are never compared as floats. Null when it is not a money amount. */
export function toPaisa(amount: string | number): number | null {
  const m = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(String(amount).trim());
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null;
}

export const paidEventSchema = z.object({
  event: z.literal("payment.paid"),
  paymentId: z.string().min(1).max(200),
  orderId: z.string().min(1).max(100),
  amount: amountSchema,
  method: z.string().nullish(),
  senderNumber: z.string().nullish(),
  trxId: z.string().nullish(),
  paidAt: z.string().nullish(),
});
