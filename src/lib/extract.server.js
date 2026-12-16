import * as XLSX from "xlsx";

// Reads the first sheet of an uploaded .xlsx/.csv into an array of row objects keyed by the header cells.
// (The import functions normalise header names themselves, so no AI column-mapping is needed.)
export async function extractRows(buffer) {
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return [];
  return XLSX.utils.sheet_to_json(sheet, { defval: "", raw: false });
}
