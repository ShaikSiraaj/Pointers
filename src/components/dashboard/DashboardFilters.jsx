import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { LANGUAGES, SEVERITIES, SENTIMENTS } from "@/lib/ui";

function Field({ label, value, onChange, options, allLabel = "All" }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">{label}</span>
      <select
        value={value || ""}
        onChange={(event) => onChange(event.target.value || undefined)}
        className="h-9 w-full rounded-lg border border-border bg-background px-2 text-xs text-foreground outline-none focus:border-primary/40"
      >
        <option value="">{allLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function DashboardFilters({ filters, setFilters }) {
  const { org } = useWorkspace();
  const update = (patch) => setFilters((current) => ({ ...current, ...patch }));

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">
          <SlidersHorizontal className="h-3.5 w-3.5" /> Filters
        </span>
        <button
          type="button"
          onClick={() => setFilters({ days: 30 })}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
        >
          <RotateCcw className="h-3 w-3" /> Reset
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9">
        <Field
          label="Date range"
          value={String(filters.days || 30)}
          onChange={(value) => update({ days: Number(value) || 30 })}
          allLabel="30 days"
          options={[
            { value: "7", label: "Last 7 days" },
            { value: "30", label: "Last 30 days" },
            { value: "90", label: "Last 90 days" },
            { value: "180", label: "Last 180 days" },
          ]}
        />
        <Field
          label={org?.domain === "retail" ? "Store" : "Campus"}
          value={filters.location_id}
          onChange={(value) => update({ location_id: value })}
          options={(org?.locations || []).map((l) => ({ value: l.id, label: l.name }))}
        />
        <Field
          label="Department"
          value={filters.department_id}
          onChange={(value) => update({ department_id: value })}
          options={(org?.departments || []).map((d) => ({ value: d.id, label: d.name }))}
        />
        <Field
          label="Category"
          value={filters.category}
          onChange={(value) => update({ category: value })}
          options={(org?.categories || []).map((c) => ({ value: c.name, label: c.name }))}
        />
        <Field
          label="Sentiment"
          value={filters.sentiment}
          onChange={(value) => update({ sentiment: value })}
          options={SENTIMENTS.map((s) => ({ value: s, label: s }))}
        />
        <Field
          label="Severity"
          value={filters.severity}
          onChange={(value) => update({ severity: value })}
          options={SEVERITIES.map((s) => ({ value: s, label: s }))}
        />
        <Field
          label="Source"
          value={filters.source}
          onChange={(value) => update({ source: value })}
          options={(org?.sources || []).map((s) => ({ value: s.name, label: s.name }))}
        />
        <Field
          label="Language"
          value={filters.language}
          onChange={(value) => update({ language: value })}
          options={LANGUAGES.map((l) => ({ value: l, label: l }))}
        />
        <Field
          label="Ticket status"
          value={filters.status}
          onChange={(value) => update({ status: value })}
          options={["Open", "Assigned", "In Progress", "Resolved", "Verified", "Closed", "Escalated", "On Hold"].map(
            (s) => ({ value: s, label: s })
          )}
        />
      </div>
    </div>
  );
}