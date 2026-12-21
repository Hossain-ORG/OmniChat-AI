import { test } from "node:test";
import assert from "node:assert/strict";
import { describeUserAgent } from "../src/lib/user-agent";

test("user agents read as browser · system for Account → Devices", () => {
  const cases: Array<[string, string, string, boolean]> = [
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "Chrome", "Windows", false],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0", "Edge", "Windows", false],
    ["Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0 Mobile Safari/537.36", "Samsung Internet", "Android", true],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", "Safari", "iPhone", true],
    ["Mozilla/5.0 (Linux; Android 13; V2207) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 [FBAN/EMA;FBLC/en_US;FBAV/400.0]", "Facebook", "Android", true],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5; rv:132.0) Gecko/20100101 Firefox/132.0", "Firefox", "Mac", false],
  ];
  for (const [ua, browser, os, mobile] of cases) {
    assert.deepEqual(describeUserAgent(ua), { browser, os, mobile }, ua);
  }
  assert.deepEqual(describeUserAgent(null), { browser: "", os: "", mobile: false });
});
