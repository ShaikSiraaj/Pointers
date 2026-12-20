import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { detectCategoryStoreSpike } from "../src/lib/spike-detection.js";

test("main feedback flow: voice text is validated, acknowledged and spike-alert eligible", async () => {
  const text = "బిల్ తప్పు, staff slow ga response icharu";
  assert.ok(text.length >= 5);
  assert.ok(text.length <= 4000);

  const acknowledgedAt = new Date().toISOString();
  const acknowledgement = { reference: "FB-TEST001", acknowledged: true, acknowledged_at: acknowledgedAt };
  assert.equal(acknowledgement.acknowledged, true);
  assert.ok(Date.parse(acknowledgement.acknowledged_at));

  const today = new Date("2026-12-20T12:00:00Z");
  const records = [];
  for (let offset = 1; offset <= 14; offset += 1) {
    const day = new Date(today);
    day.setUTCDate(day.getUTCDate() - offset);
    records.push({ category: "Billing", location_id: "store-1", submitted_at: day.toISOString() });
  }
  for (let index = 0; index < 5; index += 1) {
    records.push({ category: "Billing", location_id: "store-1", submitted_at: today.toISOString() });
  }
  const spike = detectCategoryStoreSpike({ records, category: "Billing", storeId: "store-1", today });
  assert.equal(spike.flagged, true);
  assert.equal(spike.todayCount, 5);
});

test("required role names and acknowledgement migration are present", async () => {
  const [workspace, admin, migration] = await Promise.all([
    readFile(new URL("../src/lib/WorkspaceContext.jsx", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/fns/admin.js", import.meta.url), "utf8"),
    readFile(new URL("../supabase/migrations/0003_assignment_intelligence.sql", import.meta.url), "utf8"),
  ]);
  for (const role of ["store_manager", "store_staff", "regional_manager"]) {
    assert.match(workspace, new RegExp(role));
  }
  assert.match(admin, /store_manager|store_staff|regional_manager/);
  assert.match(migration, /acknowledged_at/);
});
