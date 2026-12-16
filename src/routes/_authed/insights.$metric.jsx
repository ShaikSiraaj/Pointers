import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Loader2, RefreshCw } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import StatCard from "@/components/app/StatCard";
import StatusBadge from "@/components/app/StatusBadge";
import EmptyState from "@/components/app/EmptyState";
import { Button } from "@/components/ui/button";
import { getMetricDetail } from "@/lib/fns/metrics";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { formatDate } from "@/lib/ui";

export const Route = createFileRoute("/_authed/insights/$metric")({
  validateSearch: (search) => ({ days: typeof search.days === "number" ? search.days : undefined }),
  head: () => ({ meta: [{ title: "KPI detail · POINTERS" }] }),
  component: InsightPage,
});

function InsightPage() {
  const { metric } = Route.useParams();
  const { days } = Route.useSearch();
  const { org } = useWorkspace();
  const window = days || 30;

  const query = useQuery({
    queryKey: ["metric", org?.id, metric, window],
    queryFn: () => getMetricDetail({ data: { metric, filters: { days: window } } }),
    enabled: Boolean(org?.id),
  });

  const data = query.data;

  return (
    <div className="space-y-5">
      <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
        <Link to="/dashboard">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to overview
        </Link>
      </Button>

      <PageHeader
        eyebrow="KPI detail"
        title={data?.title || "Loading…"}
        description={data?.description || ""}
        actions={
          <Button variant="outline" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
            {query.isFetching ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-1.5 h-4 w-4" />
            )}
            Refresh
          </Button>
        }
      />

      {query.isLoading ? (
        <div className="flex items-center justify-center rounded-xl border border-border bg-card py-24 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Calculating this metric…
        </div>
      ) : query.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          {query.error.message || "This metric could not be loaded."}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {data.stats.map((stat) => (
              <StatCard key={stat.label} label={stat.label} value={stat.value} sub={stat.hint} />
            ))}
          </div>

          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
            <div className="flex items-center justify-between border-b border-border bg-muted/30 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-foreground">Supporting records</p>
                <p className="text-[11px] text-muted-foreground">
                  {data.items.length} record{data.items.length === 1 ? "" : "s"} · window: last {data.days} days
                </p>
              </div>
            </div>

            {!data.items.length ? (
              <EmptyState
                icon={RefreshCw}
                title="Nothing matches this metric yet"
                description="Records appear here as soon as feedback and tickets match the KPI."
                action={
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/dashboard">Back to overview</Link>
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-border">
                {data.items.map((item) => (
                  <Link
                    key={`${item.kind}-${item.id}`}
                    to={item.href}
                    className="flex flex-col gap-1.5 px-4 py-3 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-medium text-foreground">{item.title}</span>
                        {item.status && <StatusBadge kind="ticket" value={item.status} />}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground">{item.subtitle}</p>
                      {item.meta && (
                        <p className="mt-1 truncate text-[10px] uppercase tracking-wide text-muted-foreground">{item.meta}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground">
                      {item.extra && (
                        <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-foreground">{item.extra}</span>
                      )}
                      {item.severity && <StatusBadge kind="severity" value={item.severity} />}
                      <span className="whitespace-nowrap">{formatDate(item.date)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}