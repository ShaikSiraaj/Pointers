import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Radar, RefreshCw, ShieldAlert, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import AlertCueButton from "@/components/app/AlertCueButton";
import StatusBadge from "@/components/app/StatusBadge";
import EmptyState from "@/components/app/EmptyState";
import { Button } from "@/components/ui/button";
import { listAlerts } from "@/lib/fns/workspace";
import { detectEmerging, updateAlert } from "@/lib/fns/feedback";
import { usePermissions, useWorkspace } from "@/lib/WorkspaceContext";
import { formatDate } from "@/lib/ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/emerging")({
  head: () => ({ meta: [{ title: "Emerging issues · POINTERS" }] }),
  component: EmergingPage,
});

const edge = {
  Critical: "border-l-red-500",
  High: "border-l-orange-500",
  Medium: "border-l-amber-400",
  Low: "border-l-emerald-500",
};

function EmergingPage() {
  const { org } = useWorkspace();
  const { isManager } = usePermissions();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("active");
  const [locationFilter, setLocationFilter] = useState("");

  const alerts = useQuery({
    queryKey: ["alerts", org?.id],
    queryFn: () => listAlerts(),
    enabled: Boolean(org?.id),
  });

  const detect = useMutation({
    mutationFn: () => detectEmerging({ data: {} }),
    onSuccess: (result) => {
      toast.success(result.created ? `${result.created} new alert(s)` : "No new emerging issues detected");
      alerts.refetch();
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) => toast.error(error.message || "Detection failed"),
  });

  const setStatus = useMutation({
    mutationFn: ({ id, status }) => updateAlert({ data: { id, status } }),
    onSuccess: () => {
      toast.success("Alert updated");
      alerts.refetch();
    },
    onError: (error) => toast.error(error.message || "Could not update the alert"),
  });

  const items = (alerts.data || []).filter((alert) => {
    if (locationFilter && alert.location_id !== locationFilter) return false;
    if (statusFilter === "active") return ["Open", "Investigating"].includes(alert.status);
    if (statusFilter === "resolved") return ["Resolved", "Dismissed"].includes(alert.status);
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex justify-end"><AlertCueButton /></div>
      <PageHeader
        eyebrow="Early warning"
        title="Emerging issues"
        description="Weekly complaint rates compared against each location's own history. An alert needs at least two supporting records."
        actions={
          isManager && (
            <Button size="sm" onClick={() => detect.mutate()} disabled={detect.isPending}>
              {detect.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Radar className="mr-1.5 h-4 w-4" />}
              Run detection now
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card px-4 py-3 shadow-card">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Filter</span>
        {[
          { key: "active", label: "Active" },
          { key: "resolved", label: "Closed" },
          { key: "all", label: "All" },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-all ${
              statusFilter === tab.key
                ? "bg-primary text-primary-foreground shadow-sm"
                : "bg-muted text-muted-foreground hover:bg-muted/70 hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
        <select
          value={locationFilter}
          onChange={(event) => setLocationFilter(event.target.value)}
          className="ml-auto h-8 rounded-lg border border-border bg-background px-2 text-xs"
        >
          <option value="">All locations</option>
          {(org?.locations || []).map((location) => (
            <option key={location.id} value={location.id}>{location.name}</option>
          ))}
        </select>
        <button type="button" onClick={() => alerts.refetch()} className="rounded-lg p-1.5 text-muted-foreground hover:text-foreground">
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      {alerts.isLoading ? (
        <div className="flex items-center justify-center rounded-xl border border-border bg-card py-20 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Checking complaint rates…
        </div>
      ) : !items.length ? (
        <div className="rounded-xl border border-border bg-card">
          <EmptyState
            icon={Radar}
            title="No emerging issues right now"
            description="Detection compares the last 7 days with the previous four weeks. Run it again after new feedback arrives."
          />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {items.map((alert) => (
            <div
              key={alert.id}
              className={cn(
                "rounded-xl border border-l-[3px] border-border bg-card p-5 shadow-card transition-shadow hover:shadow-lift",
                edge[alert.severity] || "border-l-border"
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold">{alert.category}</h3>
                    <StatusBadge kind="severity" value={alert.severity} />
                    <StatusBadge kind="ticket" value={alert.status} />
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {alert.scope_type === "company" ? "Company-wide" : alert.location_name} · detected {formatDate(alert.detected_at, true)}
                  </p>
                  {alert.change_details?.signal && (
                    <p className="mt-1 text-[10px] font-medium capitalize text-primary">
                      {alert.change_details.signal.replaceAll("_", " ")}
                    </p>
                  )}
                  {alert.change_details?.review_status === "pending" && (
                    <p className="mt-1 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                      Semantic grouping is a candidate and needs human review
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="font-heading text-xl font-semibold text-red-600 dark:text-red-400">{alert.current_count}</p>
                  <p className="text-[10px] text-muted-foreground">last 7 days</p>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-muted/60 px-3 py-2 text-center">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Baseline</p>
                  <p className="text-sm font-semibold">{alert.baseline_rate}/wk</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Change</p>
                  <p className="text-sm font-semibold text-red-600 dark:text-red-400">
                    {alert.change_percent > 0 ? "+" : ""}{alert.change_percent}%
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Confidence</p>
                  <p className="text-sm font-semibold">{Math.round((alert.confidence || 0) * 100)}%</p>
                </div>
              </div>

              {Array.isArray(alert.change_details?.affected_locations) && (
                <p className="mt-2 text-[10px] text-muted-foreground">
                  Affected branches: {alert.change_details.affected_locations.join(", ") || "—"}
                </p>
              )}
              {alert.change_details?.event_title && (
                <p className="mt-2 rounded-md bg-amber-50 px-2.5 py-2 text-[10px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                  Recorded change: {alert.change_details.event_title} · {formatDate(alert.change_details.event_at)}.
                  Timing association only; this does not establish causation.
                </p>
              )}
              <p className="mt-3 text-xs leading-relaxed text-foreground">{alert.recommended_action}</p>
              {alert.department_name && (
                <p className="mt-1 text-[11px] text-muted-foreground">Responsible: {alert.department_name}</p>
              )}

              <div className="mt-3">
                <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <TrendingUp className="h-3 w-3" /> Supporting evidence ({alert.evidence?.length || 0})
                </p>
                <ul className="mt-1.5 space-y-1.5">
                  {(alert.evidence || []).map((item) => (
                    <li key={item.id} className="rounded-lg border border-border px-2.5 py-1.5">
                      <Link to="/feedback/$id" params={{ id: item.id }} className="font-mono text-[10px] text-primary">
                        {item.reference}
                      </Link>
                      <p className="line-clamp-1 text-[11px] text-muted-foreground">{item.text}</p>
                    </li>
                  ))}
                </ul>
              </div>

              {isManager && ["Open", "Investigating"].includes(alert.status) && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
                  {alert.status === "Open" && (
                    <Button size="sm" variant="outline" onClick={() => setStatus.mutate({ id: alert.id, status: "Investigating" })}>
                      Start investigating
                    </Button>
                  )}
                  <Button size="sm" onClick={() => setStatus.mutate({ id: alert.id, status: "Resolved" })}>
                    Mark resolved
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setStatus.mutate({ id: alert.id, status: "Dismissed" })}>
                    Dismiss
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="flex items-start gap-2 rounded-xl border border-border bg-card px-4 py-3 text-[11px] text-muted-foreground">
        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
        Detection uses only feedback available at the time it runs. An alert is a signal for human investigation, never a
        conclusion about an individual.
      </div>
    </div>
  );
}