import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import KpiGrid from "@/components/dashboard/KpiGrid";
import ChartsGrid from "@/components/dashboard/ChartsGrid";
import { RecurringPanel } from "@/components/dashboard/SidePanels";
import { getDashboard } from "@/lib/fns/workspace";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/analytics")({
  head: () => ({ meta: [{ title: "Sentiment analytics · POINTERS" }] }),
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const { org } = useWorkspace();
  const [days, setDays] = useState(90);

  const data = useQuery({
    queryKey: ["analytics", org?.id, days],
    queryFn: () => getDashboard({ data: { filters: { days } } }),
    enabled: Boolean(org?.id),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sentiment analytics"
        description="How people feel, in which language, at which location — and whether the negative signal is being worked."
        actions={
          <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
            {[30, 90, 180].map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setDays(option)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium",
                  days === option ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                )}
              >
                {option}d
              </button>
            ))}
          </div>
        }
      />

      {!org || data.isLoading ? (
        <div className="flex items-center justify-center rounded-xl border border-border bg-card py-24 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Calculating sentiment…
        </div>
      ) : data.error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          {data.error.message}
        </p>
      ) : (
        <>
          <KpiGrid kpis={data.data.kpis} />
          <ChartsGrid data={data.data} />
          <div className="grid gap-4 lg:grid-cols-2">
            <RecurringPanel items={data.data.topRecurring} />
            <div className="rounded-xl border border-border bg-card p-5">
              <h3 className="text-sm font-semibold">Reading this data responsibly</h3>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-muted-foreground">
                <li>• Sentiment is an AI estimate with a confidence value, not a fact. Low-confidence records sit in the human review queue.</li>
                <li>• Small groups are never shown as separate statistics, so an anonymous submitter cannot be identified.</li>
                <li>• No teacher or student is ranked by these predictions, and no disciplinary action is automated.</li>
                <li>• A positive score does not cancel a severe complaint: critical issues are tracked independently.</li>
              </ul>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-muted/60 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Satisfaction</p>
                  <p className="mt-0.5 font-heading text-lg font-semibold">{data.data.kpis.satisfaction || "—"}/5</p>
                </div>
                <div className="rounded-lg bg-muted/60 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Resolution rate</p>
                  <p className="mt-0.5 font-heading text-lg font-semibold">{data.data.kpis.resolutionRate}%</p>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}