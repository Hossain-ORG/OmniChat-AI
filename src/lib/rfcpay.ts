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
  /** cancelled / failed are newer: older gateways only answer pending, paid or expired. */
  status: z.enum(["pending", "paid", "expired", "cancelled", "failed"]),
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

const errorCode = (body: unknown) =>
  z.object({ code: z.string() }).safeParse(body).data?.code ?? null;
const apiHeaders = () => {
  if (!env.rfcpayApiKey) throw new RfcpayError("config", "RFCPAY_API_KEY is not set");
  return { "content-type": "application/json", "x-api-key": env.rfcpayApiKey };
};

const transactionSchema = z.object({
  trxId: z.string(),
  amount: amountSchema,
  method: z.string().nullish(),
  /** Rocket may send it masked (***283). */
  senderNumber: z.string().nullish(),
  receivedAt: z.string().nullish(),
  matched: z.boolean(),
  matchedPaymentId: z.string().nullish(),
  matchedOrderId: z.string().nullish(),
});
export type RfcpayTransaction = z.infer<typeof transactionSchema>;

/** Money RFC Pay received with this TrxID. Null when there is none, or it belongs to another merchant. */
export async function lookupTransaction(trxId: string): Promise<RfcpayTransaction | null> {
  const { status, body } = await call(
    `/api/transactions/${encodeURIComponent(trxId)}`,
    { headers: apiHeaders() },
    STATUS_TIMEOUT_MS,
  );
  if (status === 404) return null;
  if (status === 401) throw new RfcpayError("config", "RFC Pay refused the API key (wrong or paused)");
  if (status === 429) throw new RfcpayError("unavailable", "RFC Pay rate limit");
  const parsed = transactionSchema.safeParse(body);
  if (status !== 200 || !parsed.success) throw new RfcpayError("unavailable", `RFC Pay transaction lookup answered ${status}`);
  return parsed.data;
}

export type MatchOutcome =
  | { ok: true; paymentId: string; orderId: string; trxId: string; amount: string | number }
  | {
      ok: false;
      code: "NOT_FOUND" | "ALREADY_PAID" | "TRX_ALREADY_USED" | "AMOUNT_MISMATCH";
      sessionAmount?: string | number;
      transactionAmount?: string | number;
    };

/**
 * Attaches money RFC Pay received (by TrxID) to a checkout session by hand. On success RFC Pay marks the
 * session paid at the amount that really arrived and sends payment.paid with manual: true.
 */
export async function matchPayment(input: {
  paymentId: string;
  trxId: string;
  force?: boolean;
  note?: string;
}): Promise<MatchOutcome> {
  const { status, body } = await call(
    `/api/payments/${encodeURIComponent(input.paymentId)}/match`,
    {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify({ trxId: input.trxId, force: input.force ?? false, note: input.note || undefined }),
    },
    CREATE_TIMEOUT_MS,
  );
  if (status === 401) throw new RfcpayError("config", "RFC Pay refused the API key (wrong or paused)");
  const code = errorCode(body);
  if (status === 404) return { ok: false, code: "NOT_FOUND" };
  if (status === 409) return { ok: false, code: code === "TRX_ALREADY_USED" ? "TRX_ALREADY_USED" : "ALREADY_PAID" };
  if (status === 400 && code === "AMOUNT_MISMATCH") {
    const m = z.object({ sessionAmount: amountSchema, transactionAmount: amountSchema }).safeParse(body);
    return { ok: false, code: "AMOUNT_MISMATCH", ...(m.success ? m.data : {}) };
  }
  const parsed = z
    .object({ paymentId: z.string(), orderId: z.string(), status: z.literal("paid"), trxId: z.string(), amount: amountSchema })
    .safeParse(body);
  if (status !== 200 || !parsed.success || parsed.data.paymentId !== input.paymentId) {
    throw new RfcpayError("unavailable", `RFC Pay match answered ${status}`);
  }
  return { ok: true, ...parsed.data };
}

/** Cancels an open checkout session. "paid" when it was paid in the meantime. */
export async function cancelPayment(paymentId: string): Promise<"cancelled" | "paid" | "not_found"> {
  const { status, body } = await call(
    `/api/payments/${encodeURIComponent(paymentId)}/cancel`,
    { method: "POST", headers: apiHeaders() },
    STATUS_TIMEOUT_MS,
  );
  if (status === 401) throw new RfcpayError("config", "RFC Pay refused the API key (wrong or paused)");
  if (status === 409) return "paid";
  if (status === 404) return "not_found";
  if (status !== 200 || z.object({ status: z.literal("cancelled") }).safeParse(body).success === false) {
    throw new RfcpayError("unavailable", `RFC Pay cancel answered ${status}`);
  }
  return "cancelled";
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

/** A checkout session that ended without money: ran out of time, cancelled by the customer, or failed. */
export const closedEventSchema = z.object({
  event: z.enum(["payment.expired", "payment.cancelled", "payment.failed"]),
  paymentId: z.string().min(1).max(200),
  orderId: z.string().min(1).max(100),
});
