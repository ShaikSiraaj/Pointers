import test from "node:test";
import assert from "node:assert/strict";
import { chunkRows, mergeImportSummary } from "../src/lib/import-batches.js";

test("chunkRows splits large files at the request size without dropping rows", () => {
  const rows = Array.from({ length: 501 }, (_, index) => index);
  const batches = chunkRows(rows);

  assert.deepEqual(batches.map((batch) => batch.length), [500, 1]);
  assert.deepEqual(batches.flat(), rows);
});

test("mergeImportSummary aggregates counts and offsets per-batch row errors", () => {
  const summary = { created: 0, skipped: 0, errors: [], credentials: [] };
  mergeImportSummary(summary, {
    created: 500,
    assignments: 350,
    skipped: 1,
    errors: [{ row: 12, message: "Invalid row" }],
    credentials: [{ email: "one@example.com", password: "temp" }],
  });
  mergeImportSummary(summary, {
    created: 1,
    errors: [{ row: 2, message: "Another invalid row" }],
  }, 500);

  assert.equal(summary.created, 501);
  assert.equal(summary.assignments, 350);
  assert.equal(summary.skipped, 1);
  assert.deepEqual(summary.errors.map((error) => error.row), [12, 502]);
  assert.equal(summary.credentials.length, 1);
});
