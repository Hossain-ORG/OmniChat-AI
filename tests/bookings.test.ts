import { test } from "node:test";
import assert from "node:assert/strict";
import { checkBookingDate } from "../src/lib/bookings";

// Sunday 13 Dec 2026, 15:30 in Dhaka
const NOW = new Date("2026-12-13T09:30:00Z");
const OFF = ["Friday"];

test("ISO date on an off day is refused", () => {
  const r = checkBookingDate("2026-12-18", OFF, NOW); // Friday
  assert.equal(r.ok, false);
  assert.match(!r.ok ? r.error : "", /Friday is a weekly off day/);
});

test("ISO date on an open day is allowed, past dates are refused", () => {
  assert.deepEqual(checkBookingDate("2026-12-17", OFF, NOW), { ok: true }); // Thursday
  assert.deepEqual(checkBookingDate("2026-12-13", OFF, NOW), { ok: true }); // today
  assert.equal(checkBookingDate("2026-12-12", OFF, NOW).ok, false);
  assert.equal(checkBookingDate("2026-02-30", OFF, NOW).ok, false);
});

test("weekday names in Bangla / Banglish / English are checked too", () => {
  assert.equal(checkBookingDate("শুক্রবার বিকেলে", OFF, NOW).ok, false);
  assert.equal(checkBookingDate("shukrobar", OFF, NOW).ok, false);
  assert.equal(checkBookingDate("next Friday", OFF, NOW).ok, false);
  assert.deepEqual(checkBookingDate("শনিবার", OFF, NOW), { ok: true });
});

test("free text without a day, or no off days, passes", () => {
  assert.deepEqual(checkBookingDate("as soon as possible", OFF, NOW), { ok: true });
  assert.deepEqual(checkBookingDate(null, OFF, NOW), { ok: true });
  assert.deepEqual(checkBookingDate("2026-12-18", [], NOW), { ok: true });
});
