import { test } from "node:test";
import assert from "node:assert/strict";
import { canDeleteUpload } from "../src/lib/upload-scope";
import type { MemberAccess } from "../src/lib/permissions";

const owner: MemberAccess = { role: "OWNER", permissions: [] };
const inboxMod: MemberAccess = { role: "MODERATOR", permissions: ["inbox"] };
const me = (access: MemberAccess = owner) => ({ userId: "u1", isSuperAdmin: false, workspace: { slug: "rfc-gadget-ab12", access } });

test("own business files can be deleted; other businesses' can't", () => {
  assert.equal(canDeleteUpload("omnichat/rfc-gadget-ab12/products/phone-x1", me()), true);
  assert.equal(canDeleteUpload("omnichat/other-shop-zz99/products/phone-x1", me()), false);
  assert.equal(canDeleteUpload("omnichat/rfc-gadget-ab12/../other/products/x", me()), false);
  assert.equal(canDeleteUpload(null, me()), false);
});

test("a moderator may delete only in modules they have", () => {
  assert.equal(canDeleteUpload("omnichat/rfc-gadget-ab12/chat/img1", me(inboxMod)), true);
  assert.equal(canDeleteUpload("omnichat/rfc-gadget-ab12/products/p1", me(inboxMod)), false);
  assert.equal(canDeleteUpload("omnichat/rfc-gadget-ab12/logo/l1", me(inboxMod)), false);
  assert.equal(canDeleteUpload("omnichat/rfc-gadget-ab12/avatars/a1", me(inboxMod)), true);
});

test("user scope and platform scope", () => {
  assert.equal(canDeleteUpload("omnichat/user-u1/avatars/a", { userId: "u1", isSuperAdmin: false }), true);
  assert.equal(canDeleteUpload("omnichat/user-u2/avatars/a", { userId: "u1", isSuperAdmin: false }), false);
  assert.equal(canDeleteUpload("omnichat/platform/announcements/a", me()), false);
  assert.equal(canDeleteUpload("omnichat/platform/announcements/a", { userId: "u9", isSuperAdmin: true }), true);
});
