import { useRef, useState } from "react";
import { CheckCircle2, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { uploadPrivateFile } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { parseCsv } from "@/lib/csv";
import { chunkRows, IMPORT_BATCH_SIZE, mergeImportSummary } from "@/lib/import-batches";
import { cn } from "@/lib/utils";

const csvCell = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;

export default function ImportCard({
  title,
  description,
  columns,
  cta = "Choose file",
  onImport,
  disabled = false,
  uploadExcel = false,
  className,
}) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [fileName, setFileName] = useState("");

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setFileName(file.name);
    setResult(null);
    setBusy(true);
    try {
      let rows;
      let fileUri;
      if (/\.csv$/i.test(file.name)) {
        ({ rows } = parseCsv(await file.text()));
        if (!rows.length) throw new Error("That CSV has no data rows below the header.");
      } else if (/\.xlsx$/i.test(file.name)) {
        const XLSX = await import("xlsx");
        const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        if (!sheet) throw new Error("That Excel file has no worksheets.");
        rows = XLSX.utils.sheet_to_json(sheet, { defval: "", raw: false });
        if (!rows.length) throw new Error("That Excel file has no data rows below the header.");
        if (uploadExcel) fileUri = (await uploadPrivateFile(file)).file_uri;
      } else {
        throw new Error("Upload a .csv or .xlsx file.");
      }

      const summary = { created: 0, updated: 0, skipped: 0, departments: 0, linked: 0, errors: [], credentials: [] };
      let processedRows = 0;
      for (const batch of chunkRows(rows, IMPORT_BATCH_SIZE)) {
        try {
          const batchSummary = await onImport({
            rows: batch,
            filename: file.name,
            ...(fileUri ? { file_uri: fileUri } : {}),
          });
          mergeImportSummary(summary, batchSummary, processedRows);
          processedRows += batch.length;
        } catch (error) {
          const reason = error?.message || "The batch could not be imported.";
          if (!processedRows) throw error;
          summary.error = `Import stopped after ${processedRows} of ${rows.length} rows. Earlier batches may already have been saved. ${reason}`;
          break;
        }
      }

      setResult(summary);
      if (summary.error) toast.error(summary.error);
      else toast.success(`${file.name} imported`);
    } catch (error) {
      const message = error?.message || "The file could not be imported.";
      setResult({ error: message });
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const summaryParts = result
    ? [
        result.created != null ? `${result.created} created` : null,
        result.updated ? `${result.updated} updated` : null,
        result.linked ? `${result.linked} existing accounts linked` : null,
        result.assignments ? `${result.assignments} department owners assigned` : null,
        result.skipped ? `${result.skipped} skipped` : null,
        result.departments ? `${result.departments} departments added` : null,
      ].filter(Boolean)
    : [];

  const downloadCredentials = () => {
    const rows = [
      ["email", "password", "uses_organization_default"],
      ...result.credentials.map((credential) => [
        credential.email,
        credential.password,
        credential.usedOrganizationDefault ? "yes" : "no",
      ]),
    ];
    const blob = new Blob([rows.map((row) => row.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${fileName.replace(/\.[^.]+$/, "")}-temporary-credentials.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  return (
    <div className={cn("rounded-xl border border-border bg-card p-4 shadow-card", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <FileSpreadsheet className="h-4 w-4 text-primary" /> {title}
          </p>
          {description && <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{description}</p>}
          {columns && <p className="mt-1.5 break-words font-mono text-[10px] text-muted-foreground">Columns: {columns}</p>}
        </div>
        <div className="flex items-center gap-2">
          <input ref={inputRef} type="file" accept=".csv,.xlsx" className="hidden" onChange={handleFile} />
          <Button
            size="sm"
            variant="outline"
            disabled={busy || disabled}
            onClick={() => inputRef.current?.click()}
          >
            {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Upload className="mr-1.5 h-3.5 w-3.5" />}
            {busy ? "Importing…" : cta}
          </Button>
        </div>
      </div>

      {result && (
        <div className="mt-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-[11px]">
          {result.error ? (
            <p className="text-red-600 dark:text-red-400">{result.error}</p>
          ) : (
            <p className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" /> {fileName || "File"} imported
            </p>
          )}
          {summaryParts.length > 0 && <p className="mt-1 text-muted-foreground">{summaryParts.join(" · ")}</p>}
          {result.credentials?.length > 0 && (
            <div className="mt-2 border-t border-border pt-2">
              <p className="mb-2 text-amber-700 dark:text-amber-300">
                The download contains new members’ temporary passwords. Share it securely; passwords are shown only for this import.
              </p>
              <Button type="button" size="sm" variant="outline" onClick={downloadCredentials}>
                Download temporary credentials
              </Button>
            </div>
          )}
          {result.errors?.length > 0 && (
            <ul className="mt-1 list-disc pl-4 text-muted-foreground">
              {result.errors.map((entry) => (
                <li key={entry.row}>
                  Row {entry.row}: {entry.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}