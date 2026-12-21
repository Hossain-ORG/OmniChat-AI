import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  approveOrderByAdmin,
  handleRfcpayWebhook,
  markOrderPaid,
  needsReview,
  reconcileOrder,
  rejectOrderByAdmin,
} from "../src/lib/credit-orders";
import {
  RfcpayError,
  cancelPayment,
  createPayment,
  lookupTransaction,
  matchPayment,
  toPaisa,
  verifyWebhook,
} from "../src/lib/rfcpay";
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
    resolvedAt: null as Date | null, resolvedById: null as string | null, resolvedNote: null as string | null,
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
        const st = where.status as string | { not?: string; in?: string[] } | undefined;
        const statusOk =
          st === undefined ||
          (typeof st === "string" ? st === order.status : st.not ? st.not !== order.status : !!st.in?.includes(order.status));
        const ids = (where.paymentIds as { equals?: string[] } | undefined)?.equals;
        const idsOk = !ids || JSON.stringify(ids) === JSON.stringify(order.paymentIds);
        if (where.id !== order.id || !statusOk || !idsOk) return { count: 0 };
        const { flaggedPaymentIds, ...rest } = data;
        const push = (flaggedPaymentIds as { push: string } | undefined)?.push;
        if (push) {
          if (order.flaggedPaymentIds.includes(push)) return { count: 0 };
          order.flaggedPaymentIds.push(push);
        }
        Object.assign(order, rest);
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
  assert.equal((await send(JSON.stringify({ event: "payment.refunded" }), t)).status, 200);
  assert.equal((await send(JSON.stringify({ event: "payment.expired" }), t)).status, 400); // no ids
  assertNothingGiven();
  t.state.fail = true;
  assert.equal((await send(event(), t)).status, 500);
});

const closeEvent = (ev: string, paymentId = "pay-new") => JSON.stringify({ event: ev, paymentId, orderId: "order1" });

test("a cancelled or expired newest session closes the order; an older one does not", async () => {
  assert.equal((await send(closeEvent("payment.cancelled", "pay-old"), t)).message, "unchanged");
  assert.equal(t.state.order.status, "PENDING");
  assert.equal((await send(closeEvent("payment.cancelled"), t)).message, "closed");
  assert.equal(t.state.order.status, "CANCELLED");
  t = makeDb();
  await send(closeEvent("payment.expired"), t);
  assert.equal(t.state.order.status, "EXPIRED");
  t = makeDb();
  await send(closeEvent("payment.failed"), t);
  assert.equal(t.state.order.status, "CANCELLED");
});

test("a late payment still pays a closed order, once", async () => {
  await send(closeEvent("payment.expired"), t);
  assert.equal((await send(event(), t)).result?.outcome, "paid");
  assert.equal(t.state.order.status, "PAID");
  assert.equal((await send(closeEvent("payment.cancelled"), t)).message, "unchanged"); // paid stays paid
  assert.equal(t.state.paidCredits, 1000);
});

test("an order with a payment under review is not closed", async () => {
  await send(event({ amount: "1.00" }), t);
  await send(closeEvent("payment.expired"), t);
  assert.equal(t.state.order.status, "PENDING");
});

const admin = { adminId: "admin1" };

test("an admin approval gives the credits once, with the TrxID, and blocks a used TrxID", async () => {
  t.state.topups.push({ transactionId: "USED000001", status: "APPROVED" });
  assert.deepEqual(await approveOrderByAdmin({ orderId: "order1", trxId: "used000001", note: "", ...admin }, t.db), {
    ok: false,
    error: "trx_used",
  });
  const ok = await approveOrderByAdmin({ orderId: "order1", trxId: "abc123xyz", note: "support #12", ...admin }, t.db);
  assert.equal(ok.ok, true);
  const { order } = t.state;
  assert.deepEqual([order.status, order.trxId, order.method, order.resolvedById], ["PAID", "ABC123XYZ", "manual", "admin1"]);
  assert.equal(t.state.paidCredits, 1000);
  assert.equal(t.state.topups.at(-1)?.reviewedById, "admin1");
  assert.deepEqual(await approveOrderByAdmin({ orderId: "order1", trxId: "OTHER99999", note: "", ...admin }, t.db), {
    ok: false,
    error: "already_paid",
  });
  // The webhook arriving afterwards does not pay again.
  assert.equal((await send(event(), t)).result?.outcome === "review", true);
  assert.equal(t.state.paidCredits, 1000);
});

test("an admin approval also settles an order stuck in review", async () => {
  await send(event({ amount: "499.00" }), t);
  assert.equal(needsReview(t.state.order), true);
  await approveOrderByAdmin({ orderId: "order1", trxId: "9KJ7HD2LQ1", note: "", ...admin }, t.db);
  assert.equal(needsReview(t.state.order), false);
  assert.equal(t.state.paidCredits, 1000);
});

test("an admin rejection cancels an unpaid order; on a paid one it only closes the review", async () => {
  assert.equal((await rejectOrderByAdmin({ orderId: "order1", note: "never paid", ...admin }, t.db)).ok, true);
  assert.deepEqual([t.state.order.status, t.state.order.resolvedNote], ["CANCELLED", "never paid"]);
  assertNothingGivenExceptStatus();

  t = makeDb();
  await send(event(), t);
  assert.deepEqual(await rejectOrderByAdmin({ orderId: "order1", note: "x".repeat(5), ...admin }, t.db), {
    ok: false,
    error: "already_paid",
  });
  await send(event({ paymentId: "pay-old", trxId: "OTHER12345" }), t); // paid twice: flagged
  assert.equal(needsReview(t.state.order), true);
  assert.equal((await rejectOrderByAdmin({ orderId: "order1", note: "refunded", ...admin }, t.db)).ok, true);
  assert.equal(t.state.order.status, "PAID");
  assert.equal(needsReview(t.state.order), false);
  assert.equal(t.state.paidCredits, 1000);
});

test("a new problem payment reopens a review an admin closed", async () => {
  await send(event({ amount: "1.00" }), t);
  await rejectOrderByAdmin({ orderId: "order1", note: "refunded", ...admin }, t.db);
  assert.equal(needsReview(t.state.order), false);
  await send(event({ paymentId: "pay-old", amount: "2.00" }), t);
  assert.equal(needsReview(t.state.order), true);
});

function assertNothingGivenExceptStatus() {
  assert.equal(t.state.paidCredits, 0);
  assert.equal(t.state.topups.length, 0);
}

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

test("the status fallback closes the order when the newest session has ended unpaid", async () => {
  await withFetch((url) => statusReply({ status: url.includes("pay-new") ? "cancelled" : "pending" })(url), async () => {
    assert.deepEqual(await reconcileOrder(t.state.order, t.db), []);
  });
  assert.equal(t.state.order.status, "CANCELLED");
  t = makeDb();
  await withFetch((url) => statusReply({ status: url.includes("pay-new") ? "pending" : "expired" })(url), async () => {
    await reconcileOrder(t.state.order, t.db);
  });
  assert.equal(t.state.order.status, "PENDING"); // only the newest session decides
});

test("a gateway that is down counts as not known yet", async () => {
  await withFetch(() => Promise.reject(new TypeError("fetch failed")), async () => {
    assert.deepEqual(await reconcileOrder(t.state.order, t.db), []);
  });
  assertNothingGiven();
});

test("createPayment sends the key as a header and maps gateway errors", async () => {
  const input = { orderId: "order1", amount: 500, returnUrl: "https://app.test/r", theme: "dark", lang: "bn" } as const;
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

test("checkout needs only a package: method and number are picked on the RFC Pay page", () => {
  const schema = makeCreditCheckoutSchema("en");
  assert.equal(schema.safeParse({ packageId: "p", theme: "dark" }).success, true);
  assert.equal(schema.safeParse({ packageId: "p", orderId: "order1", theme: "light" }).success, true);
  assert.equal(schema.safeParse({ packageId: "", theme: "dark" }).success, false);
});

test("a forced manual match records the session, so its late payment.paid (other amount) is not a second payment", async () => {
  const res = await approveOrderByAdmin(
    { orderId: "order1", trxId: "7297322976", paymentId: "pay-new", method: "rocket", note: "forced", ...admin },
    t.db,
  );
  assert.equal(res.ok, true);
  assert.deepEqual([t.state.order.method, t.state.order.paidPaymentId], ["rocket", "pay-new"]);
  const late = await send(event({ amount: "39.00", trxId: "7297322976", manual: true }), t);
  assert.equal(late.result?.outcome, "already_paid");
  assert.equal(t.state.paidCredits, 1000);
});

test("lookup, match and cancel map RFC Pay answers", async () => {
  const json = (status: number, body: unknown) => () => Response.json(body, { status });
  await withFetch(json(404, { code: "TRX_NOT_FOUND" }), async () => {
    assert.equal(await lookupTransaction("ABC123"), null);
  });
  const trx = { trxId: "7297322976", amount: "39.00", method: "rocket", senderNumber: "***283", receivedAt: null, matched: false, matchedPaymentId: null, matchedOrderId: null };
  const seen = await withFetch(json(200, trx), async () => {
    assert.equal((await lookupTransaction("7297322976"))?.senderNumber, "***283");
  });
  assert.equal((seen[0].init?.headers as Record<string, string>)["x-api-key"], "test-key");

  await withFetch(json(400, { code: "AMOUNT_MISMATCH", sessionAmount: "500.00", transactionAmount: "480.00" }), async () => {
    assert.deepEqual(await matchPayment({ paymentId: "pay-new", trxId: "X1" }), {
      ok: false, code: "AMOUNT_MISMATCH", sessionAmount: "500.00", transactionAmount: "480.00",
    });
  });
  await withFetch(json(409, { code: "TRX_ALREADY_USED" }), async () => {
    assert.equal((await matchPayment({ paymentId: "pay-new", trxId: "X1" })).ok === false, true);
  });
  await withFetch(json(404, { code: "NOT_FOUND" }), async () => {
    assert.deepEqual(await matchPayment({ paymentId: "pay-new", trxId: "X1" }), { ok: false, code: "NOT_FOUND" });
  });
  await withFetch(json(200, { paymentId: "pay-new", orderId: "order1", status: "paid", trxId: "X1", amount: "500.00" }), async () => {
    assert.equal((await matchPayment({ paymentId: "pay-new", trxId: "X1" })).ok, true);
  });

  await withFetch(json(200, { paymentId: "pay-new", orderId: "order1", status: "cancelled" }), async () => {
    assert.equal(await cancelPayment("pay-new"), "cancelled");
  });
  await withFetch(json(409, { code: "ALREADY_PAID" }), async () => {
    assert.equal(await cancelPayment("pay-new"), "paid");
  });
  await withFetch(json(500, {}), async () => {
    await assert.rejects(cancelPayment("pay-new"), RfcpayError);
  });
});

test("close webhooks with RFC Pay's reason fields are accepted", async () => {
  const body = JSON.stringify({
    event: "payment.cancelled", paymentId: "pay-new", orderId: "order1", amount: "500.00", at: "2026-12-20T06:45:33.393Z",
    reason: "customer_cancelled", reasonText: "The customer cancelled on the checkout page",
  });
  assert.equal((await send(body, t)).message, "closed");
  assert.equal(t.state.order.status, "CANCELLED");
});
