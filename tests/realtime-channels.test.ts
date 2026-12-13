import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ADMIN_ALERTS_CHANNEL,
  ANNOUNCEMENTS_CHANNEL,
  parseChannel,
  workspaceChannel,
} from "../src/lib/realtime-channels";

test("every channel is private (requires /api/pusher/auth)", () => {
  for (const name of [ADMIN_ALERTS_CHANNEL, ANNOUNCEMENTS_CHANNEL, workspaceChannel("ws_123")]) {
    assert.ok(name.startsWith("private-"), name);
  }
});

test("parseChannel maps names to access rules", () => {
  assert.deepEqual(parseChannel(workspaceChannel("cm1abc")), { kind: "workspace", workspaceId: "cm1abc" });
  assert.deepEqual(parseChannel(ADMIN_ALERTS_CHANNEL), { kind: "admin" });
  assert.deepEqual(parseChannel(ANNOUNCEMENTS_CHANNEL), { kind: "announcements" });
});

test("parseChannel rejects public, malformed and foreign channels", () => {
  for (const name of [
    "workspace-cm1abc", // old public name
    "admin-alerts",
    "private-workspace-",
    "private-workspace-a/b",
    "private-workspace-" + "x".repeat(65),
    "presence-workspace-cm1abc",
    "private-something-else",
  ]) {
    assert.equal(parseChannel(name).kind, "unknown", name);
  }
});
