import test from "node:test";
import assert from "node:assert/strict";
import { fetchAllPages } from "../src/lib/fetch-all-pages.js";

test("fetchAllPages collects every page and stops on a short page", async () => {
  const requests = [];
  const rows = await fetchAllPages(async ({ skip, limit }) => {
    requests.push({ skip, limit });
    return Array.from({ length: Math.min(limit, 2300 - skip) }, (_, index) => skip + index);
  }, 1000);

  assert.equal(rows.length, 2300);
  assert.deepEqual(requests, [
    { skip: 0, limit: 1000 },
    { skip: 1000, limit: 1000 },
    { skip: 2000, limit: 1000 },
  ]);
});

test("fetchAllPages reports a malformed page instead of returning partial data", async () => {
  await assert.rejects(
    fetchAllPages(async () => null),
    /invalid result/
  );
});
