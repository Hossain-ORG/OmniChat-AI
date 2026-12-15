import { test } from "node:test";
import assert from "node:assert/strict";
import { lowCreditCrossed } from "../src/lib/credits";
import { LOW_CREDIT_THRESHOLD } from "../src/lib/notifications";

test("low-credit warning fires once when dropping below the threshold, and again at zero", () => {
  const T = LOW_CREDIT_THRESHOLD;
  assert.equal(lowCreditCrossed(T, T - 1), true);
  assert.equal(lowCreditCrossed(T + 1, T - 2), true); // an image reply jumping over the threshold
  assert.equal(lowCreditCrossed(T - 1, T - 2), false); // already warned
  assert.equal(lowCreditCrossed(T * 2, T * 2 - 1), false);
  assert.equal(lowCreditCrossed(1, 0), true); // ran out
  assert.equal(lowCreditCrossed(T + 5, 0), true);
  assert.equal(lowCreditCrossed(0, 0), false);
});
