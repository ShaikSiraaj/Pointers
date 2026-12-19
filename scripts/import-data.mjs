// Imports exported records (JSON or CSV, one file per entity in ./data-export) into Supabase, keeping the original ids.
// Usage: npm run import-data      (reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env)
import { createClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";
import * as XLSX from "xlsx";

const ORDER = {
  Organization: "organizations", Location: "locations", Department: "departments", IssueCategory: "issue_categories",
  FeedbackSource: "feedback_sources", Membership: "memberships", Feedback: "feedback", ExtractedIssue: "extracted_issues",
  ActionTicket: "action_tickets", TicketComment: "ticket_comments", EmergingAlert: "emerging_alerts",
  KnowledgeDocument: "knowledge_documents", Notification: "notifications", Report: "reports", AuditLog: "audit_logs",
};
const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env");
const supabase = createClient(url, key, { auth: { persistSession: false } });

// Column list per table, read from the generated schema file.
const schema = readFileSync(new URL("../src/lib/db-schema.js", import.meta.url), "utf8");
const COLUMNS = JSON.parse(schema.match(/export const COLUMNS = (\{[\s\S]*?\n\});/)[1]);

function load(entity) {
  const json = `data-export/${entity}.json`, csv = `data-export/${entity}.csv`;
  if (existsSync(json)) {
    const data = JSON.parse(readFileSync(json, "utf8"));
    return Array.isArray(data) ? data : data.items || data.data || [];
  }
  if (existsSync(csv)) {
    return XLSX.utils.sheet_to_json(XLSX.read(readFileSync(csv), { type: "buffer", raw: true }).Sheets.Sheet1, { defval: null, raw: true });
  }
  return null;
}

function fix(row, cols) {
  const out = {};
  for (const [k0, v0] of Object.entries(row)) {
    const k = k0 === "_id" ? "id" : k0;
    if (!cols.has(k)) continue;
    let v = v0;
    if (v === "") v = null;
    if (typeof v === "string" && /^[[{]/.test(v)) { try { v = JSON.parse(v); } catch { /* Keep the original string when JSON parsing fails. */ } }
    out[k] = v;
  }
  return out;
}

for (const [entity, table] of Object.entries(ORDER)) {
  const rows = load(entity);
  if (!rows) { console.log(`- ${entity}: no file, skipped`); continue; }
  const cols = new Set(COLUMNS[table]);
  let done = 0;
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200).map((r) => fix(r, cols));
    const { error } = await supabase.from(table).upsert(chunk, { onConflict: "id" });
    if (error) { console.error(`x ${entity}: ${error.message}`); process.exit(1); }
    done += chunk.length;
  }
  console.log(`+ ${entity}: ${done} rows -> ${table}`);
}
console.log("Import finished.");
