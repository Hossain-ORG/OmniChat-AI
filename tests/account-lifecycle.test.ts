import { test } from "node:test";
import assert from "node:assert/strict";
import { emailKey } from "../src/lib/email-key";
import { ACCOUNT_PURGE_DAYS, ACCOUNT_SELF_RESTORE_DAYS, deletionPhase, isWorkspaceLive } from "../src/lib/account-lifecycle";

test("addresses that reach the same inbox share one free-credit key", () => {
  assert.equal(emailKey(" Rabbi.Hossain+shop2@GMAIL.com "), "rabbihossain@gmail.com");
  assert.equal(emailKey("r.a.b.b.i@googlemail.com"), "rabbi@gmail.com");
  assert.equal(emailKey("owner+test@shop.com.bd"), "owner@shop.com.bd");
  // Dots matter outside Gmail.
  assert.equal(emailKey("first.last@yahoo.com"), "first.last@yahoo.com");
});

test("a deletion can be self-restored, then only by support, then it expires", () => {
  const day = 86_400_000;
  const asked = new Date("2026-12-01T00:00:00Z");
  const at = (days: number) => new Date(asked.getTime() + days * day);
  assert.equal(deletionPhase(asked, at(0)), "self_restore");
  assert.equal(deletionPhase(asked, at(ACCOUNT_SELF_RESTORE_DAYS - 0.01)), "self_restore");
  assert.equal(deletionPhase(asked, at(ACCOUNT_SELF_RESTORE_DAYS)), "support_restore");
  assert.equal(deletionPhase(asked, at(ACCOUNT_PURGE_DAYS - 0.01)), "support_restore");
  assert.equal(deletionPhase(asked, at(ACCOUNT_PURGE_DAYS)), "expired");
});

test("only an active, not-deleted workspace is served", () => {
  assert.equal(isWorkspaceLive({ status: "ACTIVE", deletionRequestedAt: null }), true);
  assert.equal(isWorkspaceLive({ status: "SUSPENDED", deletionRequestedAt: null }), false);
  assert.equal(isWorkspaceLive({ status: "ACTIVE", deletionRequestedAt: new Date() }), false);
  assert.equal(isWorkspaceLive({ status: "ACTIVE", deletionRequestedAt: null, deletedAt: new Date() }), false);
});
