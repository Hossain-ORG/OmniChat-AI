import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { handleRfcpayWebhook, markOrderPaid, reconcileOrder } from "../src/lib/credit-orders";
import { RfcpayError, createPayment, toPaisa, verifyWebhook } from "../src/lib/rfcpay";
import { makeCreditCheckoutSchema } from "../src/lib/validations/billing";

const SECRET = "test-webhook-secret";
process.env.RFCPAY_URL = "https://gateway.test/";
process.env.RFCPAY_API_KEY = "test-key";
process.env.RFCPAY_WEBHOOK_SECRET = SECRET;
console.error = () => undefined; // reviews and gateway errors are logged on purpose

/** Just enough of Prisma, in memory, for markOrderPaid. */
function makeDb() {
  const order = {
    id: "order1", workspaceId: "ws1", userId: "u1", packageId: "p1", packageName: "Starter", amountBdt: 500, credits: 1000,
    status: "PENDING", paymentIds: ["pay-old", "pay-new"], flaggedPaymentIds: [] as string[],
    paidPaymentId: null as string | null, method: null as string | null, trxId: null as string | null, paidAt: null as Date | null,
    workspace: { name: "Shop", deletedAt: null as Date | null },
  };
  const state = { order, paidCredits: 0, ledger: [] as unknown[], topups: [] as Array<Record<string, unknown>>, fail: false };
  type Args = { where: Record<string, unknown>; data: Record<string, unknown> };
  const db = {
    creditOrder: {
      findUnique: async ({ where }: Args) => {
        if (state.fail) throw new Error("database is down");
        return where.id === order.id ? { ...order, paymentIds: [...order.paymentIds] } : null;
      },
      updateMany: async ({ where, data }: Args) => {
        if (where.id !== order.id || (where.status && where.status !== order.status)) return { count: 0 };
        const push = (data.flaggedPaymentIds as { push: string } | undefined)?.push;
        if (push) {
          if (order.flaggedPaymentIds.includes(push)) return { count: 0 };
          order.flaggedPaymentIds.push(push);
        } else Object.assign(order, data);
        return { count: 1 };
      },
    },
    creditTopupRequest: {
      findFirst: async ({ where }: Args) => state.topups.find((t) => t.transactionId === where.transactionId && t.status === where.status) ?? null,
      create: async ({ data }: Args) => (state.topups.push(data), { id: `t${state.topups.length}` }),
    },
    workspace: {
      update: async ({ data }: Args) => void (state.paidCredits += (data.paidCredits as { increment: number }).increment),
    },
    creditTransaction: { create: async ({ data }: Args) => void state.ledger.push(data) },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  };
  return { state, db: db as unknown as Parameters<typeof markOrderPaid>[1] };
}

const event = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    event: "payment.paid", paymentId: "pay-new", orderId: "order1", amount: "500.00", method: "nagad",
    senderNumber: "01712345678", trxId: "9kj7hd2lq1", paidAt: "2026-12-17T10:00:00.000Z", manual: false, ...over,
  });

function signed(body: string, opts: { secret?: string; ageSeconds?: number } = {}) {
  const timestamp = String(Math.floor(Date.now() / 1000) - (opts.ageSeconds ?? 0));
  return { timestamp, signature: createHmac("sha256", opts.secret ?? SECRET).update(`${timestamp}.${body}`).digest("hex") };
}
const send = (body: string, t: ReturnType<typeof makeDb>, opts = {}) => handleRfcpayWebhook(body, signed(body, opts), t.db);

let t: ReturnType<typeof makeDb>;
beforeEach(() => {
  t = makeDb();
});
const assertNothingGiven = () => {
  assert.equal(t.state.order.status, "PENDING");
  assert.equal(t.state.paidCredits, 0);
  assert.equal(t.state.topups.length, 0);
  assert.equal(t.state.ledger.length, 0);
};

test("a valid webhook marks the order paid and adds the credits", async () => {
  const res = await send(event(), t);
  assert.equal(res.status, 200);
  assert.equal(res.result?.outcome, "paid");
  const { order } = t.state;
  assert.deepEqual([order.status, order.trxId, order.method, order.paidPaymentId], ["PAID", "9KJ7HD2LQ1", "nagad", "pay-new"]);
  assert.equal(order.paidAt?.toISOString(), "2026-12-17T10:00:00.000Z");
  assert.equal(t.state.paidCredits, 1000);
  assert.equal(t.state.ledger.length, 1);
  assert.equal(t.state.topups[0].status, "APPROVED");
  assert.equal(t.state.topups[0].senderNumber, "+8801712345678");
});

test("a payment of an earlier session of the same order is accepted", async () => {
  assert.equal((await send(event({ paymentId: "pay-old" }), t)).result?.outcome, "paid");
  assert.equal(t.state.paidCredits, 1000);
});

test("wrong, missing or malformed signatures are refused", async () => {
  const body = event();
  assert.equal((await send(body, t, { secret: "other" })).status, 401);
  assert.equal((await handleRfcpayWebhook(body, { timestamp: null, signature: null }, t.db)).status, 401);
  const good = signed(body);
  for (const signature of ["", "zz".repeat(32), good.signature.slice(2), `${good.signature}00`]) {
    assert.equal((await handleRfcpayWebhook(body, { ...good, signature }, t.db)).status, 401);
  }
  // The signature covers the exact raw text.
  assert.equal((await handleRfcpayWebhook(`${body} `, good, t.db)).status, 401);
  assertNothingGiven();
});

test("timestamps more than 300 seconds off are refused, both ways", async () => {
  assert.equal((await send(event(), t, { ageSeconds: 310 })).status, 401);
  assert.equal((await send(event(), t, { ageSeconds: -310 })).status, 401);
  assertNothingGiven();
  const body = event();
  assert.equal(verifyWebhook(body, signed(body, { ageSeconds: 280 }), SECRET), true);
});

test("a wrong amount is kept for manual review and answered 200", async () => {
  for (const amount of ["499.99", "500.01", "5", 499, "5e2", "abc"]) {
    const res = await send(event({ amount }), t);
    assert.equal(res.status, 200);
    assert.equal(res.result?.outcome === "review" && res.result.reason, "amount_mismatch");
  }
  assertNothingGiven();
  assert.deepEqual(t.state.order.flaggedPaymentIds, ["pay-new"]);
});

test("the admin is told once per problem payment, not on every retry", async () => {
  const first = await send(event({ amount: "1.00" }), t);
  const again = await send(event({ amount: "1.00" }), t);
  assert.equal(first.result?.outcome === "review" && first.result.firstTime, true);
  assert.equal(again.result?.outcome === "review" && again.result.firstTime, false);
});

test("an unknown order, or a payment ID that was never saved on it, gives nothing", async () => {
  const unknown = await send(event({ orderId: "nope" }), t);
  assert.equal(unknown.status, 200);
  assert.equal(unknown.result?.outcome === "review" && unknown.result.reason, "unknown_order");
  const foreign = await send(event({ paymentId: "someone-elses" }), t);
  assert.equal(foreign.result?.outcome === "review" && foreign.result.reason, "unknown_payment");
  assertNothingGiven();
});

test("the same webhook twice delivers once", async () => {
  await send(event(), t);
  const again = await send(event(), t);
  assert.equal(again.status, 200);
  assert.equal(again.result?.outcome, "already_paid");
  assert.equal(t.state.paidCredits, 1000);
  assert.equal(t.state.ledger.length, 1);
});

test("a second payment for a paid order is reported, not delivered", async () => {
  await send(event(), t);
  const second = await send(event({ paymentId: "pay-old", trxId: "OTHER12345" }), t);
  assert.equal(second.result?.outcome === "review" && second.result.reason, "paid_twice");
  assert.equal(t.state.paidCredits, 1000);
});

test("a TrxID that an admin already approved by hand is not paid out again", async () => {
  t.state.topups.push({ transactionId: "9KJ7HD2LQ1", status: "APPROVED" });
  const res = await send(event(), t);
  assert.equal(res.result?.outcome === "review" && res.result.reason, "trx_used");
  assert.equal(t.state.paidCredits, 0);
});

test("other events are ignored with 200; a database failure asks for a retry", async () => {
  assert.equal((await send(JSON.stringify({ event: "payment.expired" }), t)).status, 200);
  assertNothingGiven();
  t.state.fail = true;
  assert.equal((await send(event(), t)).status, 500);
});

/** Replaces fetch for one call; returns the requests it saw. */
async function withFetch(reply: (url: string, init?: RequestInit) => Response | Promise<Response>, run: () => Promise<void>) {
  const real = globalThis.fetch;
  const seen: Array<{ url: string; init?: RequestInit }> = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => (seen.push({ url, init }), reply(url, init))) as typeof fetch;
  try {
    await run();
  } finally {
    globalThis.fetch = real;
  }
  return seen;
}
const statusReply = (over: Record<string, unknown>) => (url: string) => {
  const paymentId = url.split("/").at(-2);
  return Response.json({ paymentId, orderId: "order1", status: "pending", amount: "500.00", method: null, trxId: null, paidAt: null, ...over });
};

test("a forged return URL (status=paid) changes nothing while the gateway says pending", async () => {
  // Whatever the URL claims, only the payments saved on the order are looked up.
  const seen = await withFetch(statusReply({ status: "pending" }), async () => {
    assert.deepEqual(await reconcileOrder(t.state.order, t.db), []);
  });
  assert.deepEqual(seen.map((s) => s.url), ["pay-old", "pay-new"].map((id) => `https://gateway.test/api/payments/${id}/status`));
  assertNothingGiven();
});

test("the status fallback pays a missed webhook once, and only for a matching order", async () => {
  await withFetch(statusReply({ status: "paid", orderId: "another-order" }), async () => {
    assert.deepEqual(await reconcileOrder(t.state.order, t.db), []);
  });
  assertNothingGiven();
  await withFetch((url) => statusReply({ status: url.includes("pay-new") ? "paid" : "expired", trxId: "TRX1234567" })(url), async () => {
    assert.equal((await reconcileOrder(t.state.order, t.db))[0]?.outcome, "paid");
  });
  assert.equal((await send(event({ trxId: "TRX1234567" }), t)).result?.outcome, "already_paid"); // the webhook, late
  assert.equal(t.state.paidCredits, 1000);
});

test("a gateway that is down counts as not known yet", async () => {
  await withFetch(() => Promise.reject(new TypeError("fetch failed")), async () => {
    assert.deepEqual(await reconcileOrder(t.state.order, t.db), []);
  });
  assertNothingGiven();
});

test("createPayment sends the key as a header and maps gateway errors", async () => {
  const input = { orderId: "order1", amount: 500, method: "bkash", senderNumber: "01712345678", returnUrl: "https://app.test/r", theme: "dark", lang: "bn" } as const;
  const seen = await withFetch(
    () => Response.json({ paymentId: "p9", orderId: "order1", checkoutUrl: "https://gateway.test/pay/p9" }, { status: 201 }),
    async () => assert.deepEqual(await createPayment(input), { paymentId: "p9", checkoutUrl: "https://gateway.test/pay/p9" }),
  );
  assert.equal(seen[0].url, "https://gateway.test/api/payments/create");
  assert.equal((seen[0].init?.headers as Record<string, string>)["x-api-key"], "test-key");
  assert.deepEqual(JSON.parse(String(seen[0].init?.body)), input);

  const kindOf = async (reply: () => Response) => {
    let kind = "";
    await withFetch(reply, async () => {
      await createPayment(input).catch((e) => (kind = e instanceof RfcpayError ? e.kind : "other"));
    });
    return kind;
  };
  assert.equal(await kindOf(() => Response.json({ error: "bad key" }, { status: 401 })), "config");
  assert.equal(await kindOf(() => Response.json({ error: "bad", fieldErrors: { senderNumber: ["x"] } }, { status: 400 })), "invalid");
  assert.equal(await kindOf(() => new Response("<html>waking up</html>", { status: 502 })), "unavailable");
  assert.equal(await kindOf(() => Response.json({ paymentId: "p", orderId: "order1", checkoutUrl: "javascript:alert(1)" }, { status: 201 })), "unavailable");
});

test("amounts are compared as whole paisa", () => {
  assert.equal(toPaisa("500.00"), 50_000);
  assert.equal(toPaisa("0.1"), 10);
  assert.equal(toPaisa(1149.99), 114_999);
  for (const bad of ["", "-5", "1.234", "1,000", "NaN"]) assert.equal(toPaisa(bad), null);
});

test("checkout accepts +88 and Bangla digits, and refuses bad numbers and methods", () => {
  const schema = makeCreditCheckoutSchema("en");
  const ok = (senderNumber: string, method = "bkash") => schema.safeParse({ packageId: "p", method, senderNumber, theme: "dark" }).success;
  assert.equal(ok("+8801712345678"), true);
  assert.equal(ok("০১৭১২৩৪৫৬৭৮"), true);
  assert.equal(ok("0171234567"), false);
  assert.equal(ok(""), false);
  assert.equal(ok("01712345678", "card"), false);
});
