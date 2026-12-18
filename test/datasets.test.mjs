import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { URL } from "node:url";
import * as XLSX from "xlsx";

async function loadRows(fileName, sheetName) {
  const workbook = XLSX.read(await readFile(new URL(`./data/${fileName}`, import.meta.url)));
  return XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: null });
}

test("multilingual customer dataset has balanced labels and a 20 percent held-out split", async () => {
  const csvRows = await loadRows("multilingual_customer_feedback.csv", "Sheet1");
  const excelRows = await loadRows("multilingual_customer_feedback.xlsx", "Data");
  assert.deepEqual(excelRows, csvRows);
  assert.equal(csvRows.length, 320);
  assert.equal(new Set(csvRows.map((row) => row.record_id)).size, 320);
  assert.equal(new Set(csvRows.map((row) => row.feedback_text)).size, 320);
  assert.equal(csvRows.filter((row) => row.split === "test").length, 64);
  assert.deepEqual(
    csvRows.reduce((counts, row) => {
      counts[row.language_label] = (counts[row.language_label] || 0) + 1;
      return counts;
    }, {}),
    { English: 80, Telugu: 60, Hindi: 60, Mixed: 120 }
  );
  assert.equal(csvRows.filter((row) => row.script_or_style === "Tenglish").length, 60);
  assert.equal(csvRows.filter((row) => row.script_or_style === "Hinglish").length, 60);
  assert(csvRows.every((row) => row.is_synthetic === true));
});

test("employee and organization dataset stays English-only and timestamped", async () => {
  const csvRows = await loadRows("employee_organization_feedback.csv", "Sheet1");
  const excelRows = await loadRows("employee_organization_feedback.xlsx", "Data");
  assert.deepEqual(excelRows, csvRows);
  assert.equal(csvRows.length, 240);
  assert.equal(new Set(csvRows.map((row) => row.record_id)).size, 240);
  assert(csvRows.every((row) => row.language_label === "English"));
  assert(csvRows.every((row) => row.is_synthetic === true));
  assert(csvRows.every((row) => row.submitted_at <= row.snapshot_as_of));
  assert.equal(new Set(csvRows.map((row) => row.employee_id)).size, 60);
});
