import { test } from "node:test";
import assert from "node:assert/strict";
import { clientIp, memoryRateLimit } from "../src/lib/rate-limit";

test("memoryRateLimit allows up to the limit, then blocks until the window resets", () => {
  const key = `t:${Math.random()}`;
  const t0 = 1_000_000;
  for (let i = 0; i < 3; i++) assert.equal(memoryRateLimit(key, 3, 60_000, t0 + i).allowed, true);
  const blocked = memoryRateLimit(key, 3, 60_000, t0 + 10);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 60);
  assert.equal(memoryRateLimit(key, 3, 60_000, t0 + 60_001).allowed, true);
});

test("keys are independent", () => {
  const a = `a:${Math.random()}`;
  const b = `b:${Math.random()}`;
  assert.equal(memoryRateLimit(a, 1, 1000, 0).allowed, true);
  assert.equal(memoryRateLimit(a, 1, 1000, 1).allowed, false);
  assert.equal(memoryRateLimit(b, 1, 1000, 1).allowed, true);
});

test("clientIp prefers x-real-ip over spoofable x-forwarded-for", () => {
  assert.equal(clientIp(new Headers({ "x-real-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9" })), "1.2.3.4");
  assert.equal(clientIp(new Headers({ "x-forwarded-for": "5.6.7.8, 10.0.0.1" })), "5.6.7.8");
  assert.equal(clientIp(new Headers()), "unknown");
});
