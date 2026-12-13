import { test } from "node:test";
import assert from "node:assert/strict";
import { lowCreditCrossed } from "../src/lib/credits";

test("low-credit warning fires once when dropping below 15, and again at zero", () => {
  assert.equal(lowCreditCrossed(15, 14), true);
  assert.equal(lowCreditCrossed(16, 13), true); // an image reply (2 credits) jumping over 15
  assert.equal(lowCreditCrossed(14, 13), false); // already warned
  assert.equal(lowCreditCrossed(30, 29), false);
  assert.equal(lowCreditCrossed(1, 0), true); // ran out
  assert.equal(lowCreditCrossed(20, 0), true);
  assert.equal(lowCreditCrossed(0, 0), false);
});
