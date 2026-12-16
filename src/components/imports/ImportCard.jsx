import { useRef, useState } from "react";
import { CheckCircle2, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { uploadPrivateFile } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { parseCsv } from "@/lib/csv";
import { cn } from "@/lib/utils";

export default function ImportCard({ title, description, columns, cta = "Choose file", onImport, disabled = false, className }) {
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
      let payload;
      if (/\.csv$/i.test(file.name)) {
        const { rows } = parseCsv(await file.text());
        if (!rows.length) throw new Error("That CSV has no data rows below the header.");
        if (rows.length > 500) throw new Error("Import at most 500 rows at a time — split the file and try again.");
        payload = { rows, filename: file.name };
      } else if (/\.xlsx$/i.test(file.name)) {
        const { file_uri } = await uploadPrivateFile(file);
        payload = { file_uri, filename: file.name };
      } else {
        throw new Error("Upload a .csv or .xlsx file.");
      }

      const summary = (await onImport(payload)) || {};
      setResult(summary);
      toast.success(`${file.name} imported`);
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
        result.skipped ? `${result.skipped} skipped` : null,
        result.departments ? `${result.departments} departments added` : null,
      ].filter(Boolean)
    : [];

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
            <>
              <p className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" /> {fileName || "File"} imported
              </p>
              {summaryParts.length > 0 && <p className="mt-1 text-muted-foreground">{summaryParts.join(" · ")}</p>}
              {result.errors?.length > 0 && (
                <ul className="mt-1 list-disc pl-4 text-muted-foreground">
                  {result.errors.map((entry) => (
                    <li key={entry.row}>
                      Row {entry.row}: {entry.message}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}