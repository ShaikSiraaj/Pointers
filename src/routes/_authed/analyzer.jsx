import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Brain, Cpu, Loader2, Play, RefreshCw, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import StatusBadge from "@/components/app/StatusBadge";
import EmptyState from "@/components/app/EmptyState";
import StatCard from "@/components/app/StatCard";
import { Button } from "@/components/ui/button";
import { getAnalysisStatus, listFeedback } from "@/lib/fns/workspace";
import { analyzeFeedback, analyzePending } from "@/lib/fns/feedback";
import { runAnalysisQueue } from "@/lib/analysis-queue";
import { usePermissions, useWorkspace } from "@/lib/WorkspaceContext";
import { formatDate } from "@/lib/ui";

export const Route = createFileRoute("/_authed/analyzer")({
  head: () => ({ meta: [{ title: "AI Feedback Analyzer · POINTERS" }] }),
  component: AnalyzerPage,
});

function AnalyzerPage() {
  const { org } = useWorkspace();
  const { isManager } = usePermissions();
  const queryClient = useQueryClient();
  const [runningId, setRunningId] = useState("");
  const [batchProgress, setBatchProgress] = useState(0);
  const lastFeedbackUpdate = useRef(null);

  const analysisStatus = useQuery({
    queryKey: ["analysis-status", org?.id],
    queryFn: () => getAnalysisStatus(),
    enabled: Boolean(org?.id),
    refetchInterval: 10000,
  });

  const pending = useQuery({
    queryKey: ["analyzer", "pending", org?.id],
    queryFn: () => listFeedback({ data: { filters: { status: "pending" }, limit: 25 } }),
    enabled: Boolean(org?.id),
  });

  const failed = useQuery({
    queryKey: ["analyzer", "failed", org?.id],
    queryFn: () => listFeedback({ data: { filters: { status: "failed" }, limit: 25 } }),
    enabled: Boolean(org?.id),
  });

  const review = useQuery({
    queryKey: ["analyzer", "review", org?.id],
    queryFn: () => listFeedback({ data: { filters: { status: "analyzed" }, limit: 50 } }),
    enabled: Boolean(org?.id),
  });

  const batch = useMutation({
    mutationFn: () =>
      runAnalysisQueue(
        (limit) => analyzePending({ data: { limit } }),
        setBatchProgress
      ),
    onSuccess: (result) => {
      toast.success(
        `Analysed ${result.processed} records: ${result.succeeded} succeeded, ${result.failed} failed`
      );
    },
    onError: (error) => toast.error(error.message || "Analysis failed"),
    onSettled: () => {
      setBatchProgress(0);
      refresh();
    },
  });

  const single = useMutation({
    mutationFn: (id) => analyzeFeedback({ data: { id } }),
    onSuccess: () => {
      toast.success("Analysis complete");
      refresh();
    },
    onError: (error) => toast.error(error.message || "Analysis failed"),
    onSettled: () => setRunningId(""),
  });

  const refresh = () => {
    pending.refetch();
    failed.refetch();
    review.refetch();
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["feedback"] });
  };

  useEffect(() => {
    const update = analysisStatus.data?.lastFeedbackUpdate;
    if (!update) return;
    if (lastFeedbackUpdate.current === null) {
      lastFeedbackUpdate.current = update;
      return;
    }
    if (lastFeedbackUpdate.current !== update) {
      lastFeedbackUpdate.current = update;
      queryClient.invalidateQueries({ queryKey: ["analyzer", "pending", org?.id] });
      queryClient.invalidateQueries({ queryKey: ["analyzer", "failed", org?.id] });
      queryClient.invalidateQueries({ queryKey: ["analyzer", "review", org?.id] });
      queryClient.invalidateQueries({ queryKey: ["dashboard", org?.id] });
    }
  }, [
    analysisStatus.data?.lastFeedbackUpdate,
    org?.id,
    queryClient,
  ]);

  const needsReview = (review.data?.items || []).filter((item) => item.human_review_required);
  const provider = org?.ai_provider || "builtin";
  const externalConfigured = Boolean(org?.external_api_url);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Intelligence pipeline"
        title="AI feedback analyzer"
        description="Feedback is analysed automatically as it arrives. Monitor progress, retry failures and review sensitive or low-confidence results."
        actions={
          isManager && (
            <Button size="sm" onClick={() => batch.mutate()} disabled={batch.isPending}>
              {batch.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Play className="mr-1.5 h-4 w-4" />}
              {batch.isPending
                ? `Analysing ${batchProgress} of ${pending.data?.total ?? "all"}…`
                : `Analyse all pending (${pending.data?.total ?? 0})`}
            </Button>
          )
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="panel-gradient rounded-xl border border-border bg-card p-4 shadow-card sm:col-span-2">
          <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            <Cpu className="h-3.5 w-3.5 text-primary" /> Analysis engine
          </p>
          <p className="mt-2 text-sm font-semibold capitalize">
            {provider === "builtin" ? "Built-in AI engine" : `${provider} mode`}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            {provider === "builtin"
              ? "Structured JSON extraction, multi-issue split, priority scoring."
              : externalConfigured
              ? `External endpoint configured: ${org.external_api_url}`
              : "External endpoint is not configured — analysis is blocked until you add it."}
          </p>
        </div>
        <StatCard label="Pending" value={pending.data?.total ?? 0} icon={Brain} tone="warning" sub="Awaiting first analysis" />
        <StatCard label="Human review" value={needsReview.length} icon={ShieldAlert} tone="danger" sub="Low confidence or sensitive" />
      </div>

      {provider === "external" && !externalConfigured && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4" />
          <span>
            External ML mode is selected but no endpoint is configured, so analysis cannot run. Add the endpoint in
            Settings or switch back to the built-in engine.
          </span>
        </div>
      )}

      {[
        { key: "pending", title: "Awaiting analysis", query: pending, icon: Brain },
        { key: "failed", title: "Failed analyses", query: failed, icon: AlertTriangle },
      ].map((section) => (
        <div key={section.key} className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold">
              <section.icon className="h-4 w-4 text-primary" /> {section.title}
            </h3>
            <button type="button" onClick={() => section.query.refetch()} className="text-muted-foreground hover:text-foreground">
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
          {section.query.isLoading ? (
            <p className="px-5 py-8 text-center text-xs text-muted-foreground">Loading…</p>
          ) : !section.query.data?.items.length ? (
            <EmptyState icon={section.icon} title={`No ${section.key} records`} description="Nothing to process here right now." className="py-10" />
          ) : (
            <ul className="divide-y divide-border">
              {section.query.data.items.map((item) => (
                <li key={item.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <Link to="/feedback/$id" params={{ id: item.id }} className="text-sm font-medium hover:text-primary">
                      {item.reference}
                    </Link>
                    <p className="line-clamp-1 text-xs text-muted-foreground">{item.text}</p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">
                      {item.location} · {formatDate(item.submitted_at)} · {item.language}
                    </p>
                  </div>
                  {isManager && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={single.isPending || (provider === "external" && !externalConfigured)}
                      onClick={() => {
                        setRunningId(item.id);
                        single.mutate(item.id);
                      }}
                    >
                      {runningId === item.id ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Play className="mr-1.5 h-3.5 w-3.5" />}
                      Analyse
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold">
            <ShieldAlert className="h-4 w-4 text-amber-500" /> Human review queue
          </h3>
          <span className="text-[11px] text-muted-foreground">AI confidence below 60% or sensitive content</span>
        </div>
        {!needsReview.length ? (
          <p className="px-5 py-8 text-center text-xs text-muted-foreground">Nothing needs human review.</p>
        ) : (
          <ul className="divide-y divide-border">
            {needsReview.map((item) => (
              <li key={item.id} className="px-5 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to="/feedback/$id" params={{ id: item.id }} className="font-mono text-[11px] text-primary">
                    {item.reference}
                  </Link>
                  <StatusBadge kind="severity" value={item.severity} />
                  <StatusBadge kind="sentiment" value={item.sentiment} />
                  <span className="text-[11px] text-muted-foreground">{item.category}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.text}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}