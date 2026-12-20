import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Radar, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import KpiGrid from "@/components/dashboard/KpiGrid";
import ResolutionKpis from "@/components/dashboard/ResolutionKpis";
import DashboardFilters from "@/components/dashboard/DashboardFilters";
import ChartsGrid from "@/components/dashboard/ChartsGrid";
import RecentFeedbackTable from "@/components/dashboard/RecentFeedbackTable";
import { AlertsPanel, PendingAnalysisBanner, PriorityQueue, RecurringPanel } from "@/components/dashboard/SidePanels";
import { getAnalysisStatus, getDashboard } from "@/lib/fns/workspace";
import { analyzePending, detectEmerging } from "@/lib/fns/feedback";
import { runAnalysisQueue } from "@/lib/analysis-queue";
import { usePermissions, useWorkspace } from "@/lib/WorkspaceContext";
import { formatDate } from "@/lib/ui";

export const Route = createFileRoute("/_authed/dashboard")({
  head: () => ({ meta: [{ title: "Overview · POINTERS" }] }),
  component: DashboardPage,
});

function DashboardPage() {
  const { org } = useWorkspace();
  const { isManager } = usePermissions();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [filters, setFilters] = useState({ days: 30 });
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const lastFeedbackUpdate = useRef(null);

  const openMetric = (metric) =>
    navigate({ to: "/insights/$metric", params: { metric }, search: { days: filters.days } });

  const dashboard = useQuery({
    queryKey: ["dashboard", org?.id, filters],
    queryFn: () => getDashboard({ data: { filters } }),
    enabled: Boolean(org?.id),
    staleTime: 15000,
  });

  const analysisStatus = useQuery({
    queryKey: ["analysis-status", org?.id],
    queryFn: () => getAnalysisStatus(),
    enabled: Boolean(org?.id),
    refetchInterval: 10000,
  });

  useEffect(() => {
    const update = analysisStatus.data?.lastFeedbackUpdate;
    if (!update) return;
    if (lastFeedbackUpdate.current === null) {
      lastFeedbackUpdate.current = update;
      return;
    }
    if (lastFeedbackUpdate.current !== update) {
      lastFeedbackUpdate.current = update;
      queryClient.invalidateQueries({ queryKey: ["dashboard", org?.id] });
    }
  }, [analysisStatus.data?.lastFeedbackUpdate, org?.id, queryClient]);

  const runDetection = useMutation({
    mutationFn: () => detectEmerging({ data: {} }),
    onSuccess: (result) => {
      toast.success(result.created ? `${result.created} emerging alert(s) created` : "No new emerging issues detected");
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["alerts"] });
    },
    onError: (error) => toast.error(error.message || "Detection failed"),
  });

  const runAnalysis = useMutation({
    mutationFn: () =>
      runAnalysisQueue(
        (limit) => analyzePending({ data: { limit } }),
        setAnalysisProgress
      ),
    onSuccess: (result) => {
      toast.success(
        `Analysed ${result.processed} feedback records: ${result.succeeded} succeeded, ${result.failed} failed`
      );
    },
    onError: (error) => toast.error(error.message || "Analysis failed"),
    onSettled: async () => {
      setAnalysisProgress(0);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["analyzer"] }),
        dashboard.refetch(),
      ]);
    },
  });

  const data = dashboard.data;
  const kpis = data?.kpis;

  if (!org) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Preparing your workspace…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Command center"
        title="Overview"
        description={`${org?.name || "Workspace"} · every number below is calculated from your stored feedback, issues and tickets.`}
        actions={
          <>
            {isManager && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => runDetection.mutate()}
                disabled={runDetection.isPending}
              >
                {runDetection.isPending ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Radar className="mr-1.5 h-4 w-4" />
                )}
                Run detection
              </Button>
            )}
            <Button size="sm" asChild>
              <Link to="/submit">
                <Plus className="mr-1.5 h-4 w-4" /> Submit feedback
              </Link>
            </Button>
          </>
        }
      />

      <DashboardFilters filters={filters} setFilters={setFilters} />

      {dashboard.isLoading ? (
        <div className="flex items-center justify-center rounded-xl border border-border bg-card py-24 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Calculating your dashboard…
        </div>
      ) : dashboard.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          {dashboard.error.message || "The dashboard could not be loaded."}
          <button
            type="button"
            onClick={() => dashboard.refetch()}
            className="ml-3 inline-flex items-center gap-1 font-medium underline"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      ) : (
        <>
          {isManager && (
            <PendingAnalysisBanner
              count={kpis.pending}
              running={runAnalysis.isPending}
              progress={analysisProgress}
              onRun={() => runAnalysis.mutate()}
            />
          )}

          <KpiGrid kpis={kpis} onSelect={openMetric} />

          <ResolutionKpis kpis={kpis} onSelect={openMetric} />

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {[
              ["L2 escalations", kpis.escalatedL2],
              ["L3 escalations", kpis.escalatedL3],
              ["Approaching SLA", kpis.approachingSla],
              ["Critical unacknowledged", kpis.criticalUnacknowledged],
              ["Avg acknowledgement", `${kpis.avgAcknowledgement || 0}h`],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-border bg-card p-4">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
                <p className="mt-1 text-xl font-semibold">{value ?? 0}</p>
              </div>
            ))}
          </div>

          {data.topRepeatBranches?.length > 0 && (
            <div className="rounded-xl border border-border bg-card p-4">
              <h2 className="text-sm font-semibold">Top repeat-complaint branches</h2>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
                {data.topRepeatBranches.map((row) => (
                  <div key={`${row.location}:${row.category}`} className="rounded-lg bg-muted/50 px-3 py-2">
                    <p className="text-xs font-medium">{row.location}</p>
                    <p className="text-[10px] text-muted-foreground">{row.region} · {row.category} · {row.count}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(data.regionalMetrics?.length > 0 || data.branchMetrics?.length > 0) && (
            <div className="grid gap-4 xl:grid-cols-2">
              <div className="rounded-xl border border-border bg-card p-4">
                <h2 className="text-sm font-semibold">Region comparison</h2>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  Complaint rates appear only when all daily transaction denominators are present for the selected window.
                </p>
                <div className="mt-3 space-y-2">
                  {(data.regionalMetrics || []).slice(0, 6).map((region) => (
                    <div key={region.region} className="flex items-center justify-between gap-3 rounded-lg bg-muted/40 px-3 py-2">
                      <div>
                        <p className="text-xs font-medium">{region.region}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {region.branch_count} branches · {region.negative_count} negative/mixed reports
                        </p>
                      </div>
                      <p className="text-right text-xs font-semibold">
                        {region.complaints_per_1000_transactions == null
                          ? "Rate unavailable"
                          : `${region.complaints_per_1000_transactions}/1k`}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <h2 className="text-sm font-semibold">Branch comparison</h2>
                <div className="mt-3 space-y-2">
                  {(data.branchMetrics || []).slice(0, 6).map((branch) => (
                    <div key={branch.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted/40 px-3 py-2">
                      <div>
                        <p className="text-xs font-medium">{branch.name}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {branch.region} · {branch.negative_count} negative/mixed reports · transaction data {branch.metric_coverage_days}/{branch.metric_expected_days} days
                        </p>
                      </div>
                      <p className="text-right text-xs font-semibold">
                        {branch.complaints_per_1000_transactions == null
                          ? "Rate unavailable"
                          : `${branch.complaints_per_1000_transactions}/1k`}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="flex items-end justify-between pt-1">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Signal breakdown</h2>
              <p className="text-[11px] text-muted-foreground">Volume, sentiment and routing across the selected period</p>
            </div>
          </div>

          <ChartsGrid data={data} />

          <div className="grid min-w-0 gap-4 xl:grid-cols-[1.6fr_1fr]">
            <RecentFeedbackTable items={data.recent} />
            <div className="min-w-0 space-y-4">
              <AlertsPanel alerts={data.criticalAlerts} />
              <PriorityQueue tickets={data.priorityQueue} />
              <RecurringPanel items={data.topRecurring} />
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 text-accent" />
              <div>
                <p className="text-sm font-medium">Want the story behind these numbers?</p>
                <p className="text-xs text-muted-foreground">
                  Ask the POINTERS Assistant using this organisation's real records, or generate an executive report.
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link to="/assistant">Ask the assistant</Link>
              </Button>
              {isManager && (
                <Button size="sm" asChild>
                  <Link to="/reports">Generate report</Link>
                </Button>
              )}
            </div>
          </div>

          <p className="text-center text-[11px] text-muted-foreground">
            Data window: last {filters.days} days · last refreshed {formatDate(new Date().toISOString(), true)}
          </p>
        </>
      )}
    </div>
  );
}