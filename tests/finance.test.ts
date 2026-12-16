import { test } from "node:test";
import assert from "node:assert/strict";

import {
  addDays,
  addMonths,
  dateFromDayKey,
  dayKeyOf,
  daysBetween,
  daysLeftText,
  isValidDayKey,
  lastMonths,
  nextRenewalDay,
  periodDays,
} from "../src/lib/finance-shared";
import { makeExpenseSchema, makeRenewSchema, makeIncomeSchema } from "../src/lib/validations/finance";

test("days follow the Bangladesh calendar, not UTC", () => {
  // 20:30 UTC on the 16th is 02:30 on the 17th in Dhaka.
  assert.equal(dayKeyOf(new Date("2026-12-16T20:30:00Z")), "2026-12-17");
  assert.equal(dayKeyOf(dateFromDayKey("2026-12-17")), "2026-12-17");
  assert.equal(dateFromDayKey("2026-12-17").toISOString(), "2026-12-16T18:00:00.000Z");
});

test("renewal dates move by whole months and keep month ends valid", () => {
  assert.equal(nextRenewalDay("2026-12-16", "YEARLY"), "2027-12-16");
  assert.equal(nextRenewalDay("2026-11-30", "QUARTERLY"), "2027-02-28");
  assert.equal(nextRenewalDay("2028-01-31", "MONTHLY"), "2028-02-29");
  assert.equal(nextRenewalDay("2026-12-16", "NONE"), null);
  assert.equal(nextRenewalDay("2026-12-16", "CUSTOM"), null);
  assert.equal(addMonths("2026-03-15", -3), "2025-12-15");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("days left count whole calendar days", () => {
  assert.equal(daysBetween("2026-12-16", "2026-12-23"), 7);
  assert.equal(daysBetween("2026-12-16", "2026-12-15"), -1);
  const n = (v: number) => String(v);
  assert.equal(daysLeftText(1, false, n), "Tomorrow");
  assert.equal(daysLeftText(-2, false, n), "2 days overdue");
});

test("periods cover the right Bangladesh days", () => {
  const now = new Date("2026-12-16T10:00:00Z");
  assert.deepEqual(periodDays("month", now), { from: "2026-12-01", to: "2027-01-01" });
  assert.deepEqual(periodDays("last_month", now), { from: "2026-11-01", to: "2026-12-01" });
  assert.deepEqual(periodDays("3m", now), { from: "2026-10-01", to: "2027-01-01" });
  assert.deepEqual(periodDays("year", now), { from: "2026-01-01", to: "2027-01-01" });
  assert.deepEqual(periodDays("last_year", now), { from: "2025-01-01", to: "2026-01-01" });
  assert.deepEqual(periodDays("all", now), { from: null, to: null });
  assert.deepEqual(lastMonths(3, now), ["2026-10", "2026-11", "2026-12"]);
});

test("day keys are checked for real dates", () => {
  assert.ok(isValidDayKey("2028-02-29"));
  assert.ok(!isValidDayKey("2027-02-29"));
  assert.ok(!isValidDayKey("16/12/2026"));
});

test("an expense that renews needs a later renewal date; dollars allow cents", () => {
  const schema = makeExpenseSchema("en");
  const base = { title: "Domain", category: "DOMAIN", vendor: "", amountBdt: 1500, usdAmount: "12.99", note: "", paidAt: "2026-12-16" };
  assert.ok(schema.safeParse({ ...base, renewCycle: "NONE", renewsAt: "" }).success);
  assert.ok(schema.safeParse({ ...base, renewCycle: "YEARLY", renewsAt: "2027-12-16" }).success);
  assert.ok(!schema.safeParse({ ...base, renewCycle: "YEARLY", renewsAt: "" }).success);
  assert.ok(!schema.safeParse({ ...base, renewCycle: "YEARLY", renewsAt: "2026-12-01" }).success);
  assert.ok(!schema.safeParse({ ...base, usdAmount: "12.999", renewCycle: "NONE", renewsAt: "" }).success);
  assert.ok(!schema.safeParse({ ...base, amountBdt: Number.NaN, renewCycle: "NONE", renewsAt: "" }).success);

  const renew = makeRenewSchema("en");
  const r = { id: "x", amountBdt: 1600, usdAmount: "", paidAt: "2026-12-10", note: "" };
  assert.ok(renew.safeParse({ ...r, renewsAt: "" }).success, "empty means no further renewal");
  assert.ok(renew.safeParse({ ...r, renewsAt: "2027-12-16" }).success);
  assert.ok(!renew.safeParse({ ...r, renewsAt: "2026-12-01" }).success);
});

test("money already paid or received can't be dated in the future", () => {
  const far = "2999-01-01";
  const base = { title: "Domain", category: "DOMAIN", vendor: "", amountBdt: 1500, usdAmount: "", note: "", renewCycle: "NONE", renewsAt: "" };
  assert.ok(!makeExpenseSchema("en").safeParse({ ...base, paidAt: far }).success);
  assert.ok(!makeRenewSchema("en").safeParse({ id: "x", amountBdt: 1600, usdAmount: "", paidAt: far, note: "", renewsAt: "" }).success);
  assert.ok(!makeIncomeSchema("en").safeParse({ title: "Ad deal", source: "", amountBdt: 5000, note: "", receivedAt: far }).success);
  assert.ok(makeIncomeSchema("en").safeParse({ title: "Ad deal", source: "", amountBdt: 5000, note: "", receivedAt: "2026-01-05" }).success);
});

test("the overview filter: month by default, stepping and limits", async () => {
  const { resolveDashPeriod } = await import("../src/lib/dashboard-period");
  const now = new Date("2026-12-16T10:00:00Z");

  const m = resolveDashPeriod(undefined, undefined, now);
  assert.equal(m.view, "month");
  assert.equal(m.at, "2026-12");
  assert.deepEqual([m.from, m.to], ["2026-12-01", "2027-01-01"]);
  assert.deepEqual(m.prev, { from: "2026-11-01", to: "2026-12-01" });
  assert.equal(m.prevAt, "2026-11");
  assert.equal(m.nextAt, null, "no stepping into the future");
  assert.equal(m.keys.length, 16, "this month's chart stops at today");

  const past = resolveDashPeriod("month", "2026-02", now);
  assert.equal(past.nextAt, "2026-03");
  assert.equal(past.keys.length, 28);
  assert.equal(resolveDashPeriod("month", "2027-05", now).at, "2026-12", "a future month falls back to this one");

  const d = resolveDashPeriod("day", "2026-12-10", now);
  assert.deepEqual([d.from, d.to, d.prevAt, d.nextAt], ["2026-12-10", "2026-12-11", "2026-12-09", "2026-12-11"]);
  assert.equal(d.keys.length, 14);
  assert.equal(d.keys.at(-1), "2026-12-10");

  const y = resolveDashPeriod("year", "2025", now);
  assert.deepEqual([y.from, y.to, y.bucket, y.keys.length, y.nextAt], ["2025-01-01", "2026-01-01", "month", 12, "2026"]);
  assert.equal(resolveDashPeriod("year", undefined, now).keys.length, 12);
  assert.equal(resolveDashPeriod("year", "2020", now).prevAt, null);

  const all = resolveDashPeriod("all", "x", now);
  assert.deepEqual([all.from, all.to, all.prev, all.keys.length], [null, null, null, 12]);
});
