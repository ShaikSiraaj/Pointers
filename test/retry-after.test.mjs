import test from "node:test";
import assert from "node:assert/strict";
import { getRetryDelayMs } from "../src/lib/retry-after.js";

test("retry delay accepts Groq retry-after seconds and HTTP dates", () => {
  const now = Date.parse("2026-01-01T00:00:00.000Z");
  assert.equal(getRetryDelayMs("12", now), 12000);
  assert.equal(getRetryDelayMs("Thu, 01 Jan 2026 00:00:20 GMT", now), 20000);
});

test("retry delay applies safe defaults and caps unreasonable provider delays", () => {
  assert.equal(getRetryDelayMs(undefined), 60000);
  assert.equal(getRetryDelayMs("n/a"), 60000);
  assert.equal(getRetryDelayMs("0"), 1000);
  assert.equal(getRetryDelayMs("900"), 900000);
  assert.equal(getRetryDelayMs("999999999"), 24 * 60 * 60 * 1000);
});
