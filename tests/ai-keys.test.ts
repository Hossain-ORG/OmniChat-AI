import { test } from "node:test";
import assert from "node:assert/strict";

import { classifyAiError, decryptApiKey, encryptApiKey, keyHintOf } from "../src/lib/ai-keys";
import { makeAiKeySchema } from "../src/lib/validations/ai-keys";

// env is read lazily, so this is in place before the first key is encrypted.
process.env.AUTH_SECRET ??= "test-secret-test-secret-test-secret-1234";

const apiError = (status: number, message: string, error?: unknown) => Object.assign(new Error(message), { status, error });

test("a Gemini daily quota rests the key until Google's daily reset", () => {
  const f = classifyAiError(
    apiError(429, "429 You exceeded your current quota", [
      { error: { status: "RESOURCE_EXHAUSTED", details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }] } },
    ]),
  );
  assert.equal(f.kind, "limit");
  if (f.kind !== "limit") return;
  const hours = (f.until - Date.now()) / 3_600_000;
  assert.ok(hours > 0 && hours <= 25, `rest of ${hours}h`);
});

test("a per-minute limit rests the key for the delay Google asks for", () => {
  const f = classifyAiError(apiError(429, "429 Quota exceeded for metric ... Please retry in 33.4s."));
  assert.equal(f.kind, "limit");
  if (f.kind !== "limit") return;
  const secs = (f.until - Date.now()) / 1000;
  assert.ok(secs > 30 && secs <= 35, `rest of ${secs}s`);
});

test("an OpenAI billing quota rests the key for an hour", () => {
  const f = classifyAiError(apiError(429, "429 You exceeded your current quota, please check your plan and billing details.", { code: "insufficient_quota" }));
  assert.equal(f.kind, "limit");
  if (f.kind !== "limit") return;
  assert.ok(f.until - Date.now() > 50 * 60_000);
});

test("OpenAI and Groq waits in minutes and hours are read, up to a day", () => {
  const rest = (msg: string) => {
    const f = classifyAiError(apiError(429, msg));
    assert.equal(f.kind, "limit");
    return f.kind === "limit" ? (f.until - Date.now()) / 1000 : 0;
  };
  const groqDay = rest("429 Rate limit reached for model openai/gpt-oss-120b on requests per day (RPD): Limit 1000, Used 1000. Please try again in 1h26m24.5s.");
  assert.ok(groqDay > 5100 && groqDay < 5200, `groq rest ${groqDay}s`);
  const openaiMinute = rest("429 Rate limit reached for gpt-4o-mini on requests per min (RPM): Limit 3. Please try again in 20s.");
  assert.ok(openaiMinute > 18 && openaiMinute <= 21, `openai rest ${openaiMinute}s`);
  const short = rest("429 Please try again in 450ms.");
  assert.ok(short >= 9 && short <= 11, "at least ten seconds");
});

test("a request this provider cannot take moves on without counting against the request", () => {
  assert.equal(classifyAiError(apiError(413, "413 Request too large for model on tokens per minute (TPM): Limit 8000, Requested 12000")).kind, "unsupported");
  assert.equal(classifyAiError(apiError(400, "400 This model does not support image input")).kind, "unsupported");
  assert.equal(classifyAiError(apiError(400, "400 tool_use_failed: Failed to call a function")).kind, "unsupported");
});

test("a rejected key is invalid, a busy server is transient, a bad request is the request's fault", () => {
  assert.equal(classifyAiError(apiError(400, "400 API key not valid. Please pass a valid API key.")).kind, "invalid");
  assert.equal(classifyAiError(apiError(401, "401 Incorrect API key provided")).kind, "invalid");
  assert.equal(classifyAiError(apiError(403, "403 PERMISSION_DENIED")).kind, "invalid");
  assert.equal(classifyAiError(apiError(404, "404 models/gemini-x is not found")).kind, "invalid");
  assert.equal(classifyAiError(apiError(503, "503 The model is overloaded")).kind, "transient");
  assert.equal(classifyAiError(Object.assign(new Error("Request timed out."), { name: "APIConnectionTimeoutError" })).kind, "transient");
  assert.equal(classifyAiError(apiError(400, "400 Invalid value for 'tools'")).kind, "request");
  assert.equal(classifyAiError(new TypeError("x is not a function")).kind, "request");
});

test("stored keys are encrypted and shown only by their last four characters", () => {
  const raw = "AIzaSyExampleKey1234abcd";
  const stored = encryptApiKey(raw);
  assert.ok(!stored.includes(raw));
  assert.notEqual(encryptApiKey(raw), stored, "a fresh IV every time");
  assert.equal(keyHintOf(raw), "abcd");
  assert.equal(decryptApiKey(stored), raw, "decrypts back");
  assert.equal(decryptApiKey(stored.replace(/.$/, (c) => (c === "A" ? "B" : "A"))), null, "a tampered value is refused");
});

test("the key form needs a key when adding, a model for providers without a default, and a URL for custom", () => {
  const schema = makeAiKeySchema("en");
  const base = { label: "Gemini 1", accountEmail: "", provider: "gemini", model: "", baseUrl: "", purpose: "ALL", priority: 100, apiKey: "", enabled: true };
  assert.equal(schema.safeParse(base).success, false);
  assert.equal(schema.safeParse({ ...base, apiKey: "AIzaSyExampleKey1234" }).success, true);
  assert.equal(schema.safeParse({ ...base, id: "ck_existing", apiKey: "" }).success, true, "editing keeps the old key");
  assert.equal(schema.safeParse({ ...base, provider: "groq", apiKey: "gsk_examplekey123" }).success, false);
  assert.equal(schema.safeParse({ ...base, provider: "custom", model: "m", apiKey: "sk-examplekey123" }).success, false);
  assert.equal(schema.safeParse({ ...base, provider: "custom", model: "m", baseUrl: "https://x.test/v1", apiKey: "sk-examplekey123" }).success, true);
});
