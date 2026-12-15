import { test } from "node:test";
import assert from "node:assert/strict";
import { quickCommentCategory, shouldAutoHide } from "../src/lib/comment-moderation";

test("emoji-only and praise-only comments are casual without an AI call", () => {
  for (const c of ["Nice", "nice!!", "Wow 😍", "❤️❤️", "👍", "সুন্দর", "MashaAllah", "darun", "very nice", "অসাধারণ 🔥"]) {
    assert.equal(quickCommentCategory(c), "CASUAL", c);
  }
});

test("anything that might be a question goes to the AI", () => {
  for (const c of ["Nice, price?", "dam koto", "দাম কত", "nice product ache?", "inbox plz", "details", "অর্ডার করতে চাই", "Is this original"]) {
    assert.equal(quickCommentCategory(c), null, c);
  }
});

test("only abusive and spam comments are auto-hidden", () => {
  assert.equal(shouldAutoHide("ABUSIVE"), true);
  assert.equal(shouldAutoHide("SPAM"), true);
  assert.equal(shouldAutoHide("CASUAL"), false);
  assert.equal(shouldAutoHide("NORMAL"), false);
  assert.equal(shouldAutoHide(null), false);
});
