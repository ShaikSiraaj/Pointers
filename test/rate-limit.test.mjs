import test from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter } from "../src/lib/rate-limit.js";

test("allows requests up to the limit then blocks with a retry time", () => {
  let clock = 0;
  const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: () => clock });
  assert.ok(limiter.check("u1").allowed);
  assert.ok(limiter.check("u1").allowed);
  assert.ok(limiter.check("u1").allowed);
  const blocked = limiter.check("u1");
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
  assert.ok(limiter.check("u2").allowed, "other callers are unaffected");
});

test("allows again after the window passes", () => {
  let clock = 0;
  const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: () => clock });
  limiter.check("u1");
  assert.equal(limiter.check("u1").allowed, false);
  clock = 1500;
  assert.ok(limiter.check("u1").allowed);
});
