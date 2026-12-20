import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FileBarChart, FileDown, FileSpreadsheet, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/app/EmptyState";
import { Button } from "@/components/ui/button";
import { listReports } from "@/lib/fns/workspace";
import { downloadExcel, downloadPdf } from "@/lib/report-export";
import { generateReport } from "@/lib/fns/ai";
import { usePermissions, useWorkspace } from "@/lib/WorkspaceContext";
import { formatDate } from "@/lib/ui";

export const Route = createFileRoute("/_authed/reports")({
  head: () => ({ meta: [{ title: "Reports · POINTERS" }] }),
  component: ReportsPage,
});

const REPORT_TYPES = [
  "Daily feedback",
  "Weekly feedback",
  "Monthly feedback",
  "Quarterly",
  "Location-wise",
  "Department-wise",
  "Sentiment",
  "Emerging issue",
  "Ticket resolution",
  "Executive summary",
];

function ReportsPage() {
  const { org } = useWorkspace();
  const { canViewReports } = usePermissions();
  const [form, setForm] = useState({ report_type: "Weekly feedback", days: 7 });
  const [selected, setSelected] = useState(null);

  const reports = useQuery({
    queryKey: ["reports", org?.id],
    queryFn: () => listReports(),
    enabled: Boolean(org?.id) && canViewReports,
  });

  const generate = useMutation({
    mutationFn: () => generateReport({ data: form }),
    onSuccess: (report) => {
      toast.success("Report generated");
      setSelected(report);
      reports.refetch();
    },
    onError: (error) => toast.error(error.message || "Could not generate the report"),
  });

  const items = reports.data || [];
  const active = selected || items[0] || null;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Executive reporting"
        title="Reports"
        description="Generate a report from the stored records, read the AI narrative, then download it as Excel or PDF."
      />

      {canViewReports && (
        <div className="panel-gradient rounded-xl border border-border bg-card p-5 shadow-card print:hidden">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Report type</span>
              <select
                value={form.report_type}
                onChange={(event) => setForm({ ...form, report_type: event.target.value })}
                className="h-9 rounded-lg border border-border bg-background px-2 text-sm"
              >
                {REPORT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Period</span>
              <select
                value={form.days}
                onChange={(event) => setForm({ ...form, days: Number(event.target.value) })}
                className="h-9 rounded-lg border border-border bg-background px-2 text-sm"
              >
                {[1, 7, 30, 90, 180, 365].map((days) => (
                  <option key={days} value={days}>Last {days} day{days === 1 ? "" : "s"}</option>
                ))}
              </select>
            </label>
            <Button size="sm" onClick={() => generate.mutate()} disabled={generate.isPending}>
              {generate.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />}
              Generate report
            </Button>
          </div>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[0.55fr_1.45fr]">
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card print:hidden">
          <div className="border-b border-border px-4 py-3">
            <h3 className="text-sm font-semibold">Saved reports</h3>
          </div>
          {reports.isLoading ? (
            <p className="px-4 py-8 text-center text-xs text-muted-foreground">Loading…</p>
          ) : !items.length ? (
            <EmptyState icon={FileBarChart} title="No reports yet" description="Generate your first report." className="py-10" />
          ) : (
            <ul className="max-h-[560px] divide-y divide-border overflow-y-auto">
              {items.map((report) => (
                <li key={report.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(report)}
                    className={`w-full border-l-2 px-4 py-3 text-left transition-colors hover:bg-muted/50 ${
                      active?.id === report.id ? "border-l-primary bg-primary/[0.06]" : "border-l-transparent"
                    }`}
                  >
                    <p className="text-xs font-medium text-foreground">{report.report_type}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{formatDate(report.created_date, true)}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {!active ? (
          <div className="rounded-xl border border-border bg-card">
            <EmptyState icon={FileBarChart} title="Nothing selected" description="Generate a report to preview it here." />
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card p-6 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">{active.report_type} report</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatDate(active.period_start)} – {formatDate(active.period_end)} · prepared by {active.created_by_name}
                </p>
              </div>
              <div className="flex gap-2 print:hidden">
                <Button size="sm" variant="outline" onClick={() => downloadExcel(active)}>
                  <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" /> Excel
                </Button>
                <Button size="sm" onClick={() => downloadPdf(active, org?.name)}>
                  <FileDown className="mr-1.5 h-3.5 w-3.5" /> PDF
                </Button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Total feedback", value: active.summary?.total_feedback ?? 0 },
                { label: "Open tickets", value: active.summary?.tickets?.open ?? 0 },
                { label: "Resolved tickets", value: active.summary?.tickets?.resolved ?? 0 },
                { label: "Overdue", value: active.summary?.tickets?.overdue ?? 0 },
              ].map((stat) => (
                <div key={stat.label} className="rounded-lg bg-muted/60 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{stat.label}</p>
                  <p className="mt-0.5 font-heading text-lg font-semibold">{stat.value}</p>
                </div>
              ))}
            </div>

            {active.narrative && (
              <div className="mt-4 rounded-lg border border-primary/20 bg-primary/5 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">Executive summary</p>
                <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-foreground">{active.narrative}</p>
              </div>
            )}

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Major complaints</h3>
                <ul className="mt-2 space-y-1.5">
                  {(active.summary?.categories || []).map((row) => (
                    <li key={row.name} className="flex items-center justify-between text-xs">
                      <span className="text-foreground">{row.name}</span>
                      <span className="font-semibold text-muted-foreground">{row.value}</span>
                    </li>
                  ))}
                  {!active.summary?.categories?.length && <li className="text-xs text-muted-foreground">No complaints in this period.</li>}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Priority actions</h3>
                <ul className="mt-2 space-y-1.5">
                  {(active.summary?.priority_actions || []).map((row) => (
                    <li key={row.ticket} className="text-xs">
                      <span className="font-mono text-[10px] text-muted-foreground">{row.ticket}</span>
                      <span className="ml-1.5 text-foreground">{row.title}</span>
                      <span className="block text-[10px] text-muted-foreground">{row.department}</span>
                    </li>
                  ))}
                  {!active.summary?.priority_actions?.length && <li className="text-xs text-muted-foreground">No open priority actions.</li>}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Sentiment</h3>
                <ul className="mt-2 space-y-1.5">
                  {Object.entries(active.summary?.sentiment || {}).map(([key, value]) => (
                    <li key={key} className="flex items-center justify-between text-xs">
                      <span>{key}</span>
                      <span className="font-semibold text-muted-foreground">{value}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Emerging issues</h3>
                <ul className="mt-2 space-y-1.5">
                  {(active.summary?.emerging || []).map((row) => (
                    <li key={`${row.category}-${row.location}`} className="text-xs">
                      {row.category} · {row.location}
                      <span className="block text-[10px] text-muted-foreground">{row.current} this week vs {row.baseline} baseline</span>
                    </li>
                  ))}
                  {!active.summary?.emerging?.length && <li className="text-xs text-muted-foreground">No active emerging alerts.</li>}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}