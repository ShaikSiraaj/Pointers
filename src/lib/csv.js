// Lightweight, dependency-free CSV reader used by the import screens.
// Detects the delimiter from the header line and handles quoted values.

function detectDelimiter(headerLine) {
  const candidates = [",", "\t", ";"];
  let best = ",";
  let bestCount = -1;
  for (const candidate of candidates) {
    const count = (headerLine.match(new RegExp(candidate === "\t" ? "\\t" : candidate, "g")) || []).length;
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
}

export function parseCsv(text) {
  const clean = String(text || "").replace(/^\uFEFF/, "");
  if (!clean.trim()) return { headers: [], rows: [] };

  const firstLine = clean.split(/\r?\n/)[0] || "";
  const delimiter = detectDelimiter(firstLine);

  const records = [];
  let record = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < clean.length; index += 1) {
    const char = clean[index];

    if (quoted) {
      if (char === '"') {
        if (clean[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      record.push(field);
      field = "";
    } else if (char === "\n") {
      record.push(field);
      records.push(record);
      record = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }

  if (field !== "" || record.length) {
    record.push(field);
    records.push(record);
  }

  const filled = records.filter((row) => row.some((cell) => String(cell).trim() !== ""));
  if (!filled.length) return { headers: [], rows: [] };

  const headers = filled[0].map((header) => String(header).trim());
  const rows = filled.slice(1).map((row) => {
    const entry = {};
    headers.forEach((header, index) => {
      entry[header] = String(row[index] ?? "").trim();
    });
    return entry;
  });

  return { headers, rows };
}