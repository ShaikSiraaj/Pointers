import test from "node:test";
import assert from "node:assert/strict";
import { ANALYSIS_BATCH_SIZE, runAnalysisQueue } from "../src/lib/analysis-queue.js";

test("analysis queue processes every batch and reports progress", async () => {
  const sizes = [];
  const progress = [];
  let nextId = 0;
  const summary = await runAnalysisQueue(async (limit) => {
    sizes.push(limit);
    const remaining = 12 - nextId;
    const count = Math.min(limit, remaining);
    const results = Array.from({ length: count }, () => ({
      id: `feedback-${nextId++}`,
      ok: nextId % 4 !== 0,
    }));
    return { processed: count, results };
  }, (processed) => progress.push(processed));

  assert.deepEqual(sizes, [5, 5, 5]);
  assert.deepEqual(progress, [5, 10, 12]);
  assert.deepEqual(summary, { processed: 12, succeeded: 9, failed: 3 });
  assert.equal(ANALYSIS_BATCH_SIZE, 5);
});

test("analysis queue stops when a batch returns no pending feedback", async () => {
  let calls = 0;
  const summary = await runAnalysisQueue(async () => {
    calls += 1;
    return { processed: 0, results: [] };
  });

  assert.equal(calls, 1);
  assert.deepEqual(summary, { processed: 0, succeeded: 0, failed: 0 });
});

test("analysis queue waits for provider rate limits and retries the same feedback", async () => {
  let calls = 0;
  const summary = await runAnalysisQueue(async () => {
    calls += 1;
    return calls === 1
      ? {
          processed: 1,
          retryAfterMs: 1,
          results: [{ id: "feedback-1", ok: false, retryable: true, retryAfterMs: 1 }],
        }
      : { processed: 1, results: [{ id: "feedback-1", ok: true }] };
  });

  assert.equal(calls, 2);
  assert.deepEqual(summary, { processed: 1, succeeded: 1, failed: 0 });
});

test("analysis queue stops rather than reprocessing a feedback record", async () => {
  let calls = 0;
  await assert.rejects(
    runAnalysisQueue(async () => {
      calls += 1;
      return {
        processed: ANALYSIS_BATCH_SIZE,
        results: Array.from({ length: ANALYSIS_BATCH_SIZE }, (_, index) => ({
          id: `feedback-${index}`,
          ok: true,
        })),
      };
    }),
    /still pending after a batch/
  );
  assert.equal(calls, 2);
});
