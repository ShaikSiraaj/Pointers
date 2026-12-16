import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Inbox, Loader2, Search, ShieldAlert, X } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import StatusBadge from "@/components/app/StatusBadge";
import EmptyState from "@/components/app/EmptyState";
import { Button } from "@/components/ui/button";
import { listFeedback } from "@/lib/fns/workspace";
import { importFeedback } from "@/lib/fns/imports";
import ImportCard from "@/components/imports/ImportCard";
import { usePermissions, useWorkspace } from "@/lib/WorkspaceContext";
import { LANGUAGES, SEVERITIES, SENTIMENTS, formatDate } from "@/lib/ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/feedback/")({
  validateSearch: (search) => ({ q: typeof search.q === "string" ? search.q : undefined }),
  head: () => ({ meta: [{ title: "All feedback · POINTERS" }] }),
  component: FeedbackListPage,
});

const fieldClass =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-background pl-3 pr-8 text-xs text-foreground shadow-sm";

function FeedbackListPage() {
  const { q } = Route.useSearch();
  const { org } = useWorkspace();
  const { isManager } = usePermissions();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState(q || "");
  const [query, setQuery] = useState(q || "");
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({});

  const data = useQuery({
    queryKey: ["feedback", org?.id, filters, query, page],
    queryFn: () => listFeedback({ data: { filters, q: query || undefined, page, limit: 20 } }),
    enabled: Boolean(org?.id),
  });

  const update = (patch) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(1);
  };

  const activeCount = Object.values(filters).filter(Boolean).length + (query ? 1 : 0);

  const clearAll = () => {
    setFilters({});
    setSearch("");
    setQuery("");
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Feedback inbox"
        title="All feedback"
        description="Every submission with its AI analysis. Restricted records stay hidden unless you are authorised."
        actions={
          <Button asChild size="sm">
            <Link to="/submit">Submit feedback</Link>
          </Button>
        }
      />

      {isManager && (
        <ImportCard
          title="Import feedback from CSV or Excel"
          description="Rows are validated, matched to your locations and categories, then queued for AI analysis."
          columns="text, rating, category, location, department, source, language, date, name, email, anonymous"
          cta="Import feedback"
          onImport={async (payload) => {
            const summary = await importFeedback({ data: payload });
            await queryClient.invalidateQueries({ queryKey: ["feedback"] });
            return summary;
          }}
        />
      )}

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
        <div className="border-b border-border bg-muted/30 px-4 py-3.5">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setQuery(search);
              setPage(1);
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search text, reference or category"
                className="h-9 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm text-foreground shadow-sm outline-none transition-all placeholder:text-muted-foreground focus:border-primary/40 focus:ring-2 focus:ring-primary/15"
              />
            </div>
            <Button type="submit" size="sm" variant="outline" className="sm:w-24">
              Search
            </Button>
          </form>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select value={filters.location_id || ""} onChange={(e) => update({ location_id: e.target.value || undefined })} className={cn(fieldClass, "sm:w-[150px]")}>
              <option value="">All locations</option>
              {(org?.locations || []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
            <select value={filters.category || ""} onChange={(e) => update({ category: e.target.value || undefined })} className={cn(fieldClass, "sm:w-[150px]")}>
              <option value="">All categories</option>
              {(org?.categories || []).map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
            <select value={filters.sentiment || ""} onChange={(e) => update({ sentiment: e.target.value || undefined })} className={cn(fieldClass, "sm:w-[130px]")}>
              <option value="">Any sentiment</option>
              {SENTIMENTS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={filters.severity || ""} onChange={(e) => update({ severity: e.target.value || undefined })} className={cn(fieldClass, "sm:w-[130px]")}>
              <option value="">Any severity</option>
              {SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={filters.language || ""} onChange={(e) => update({ language: e.target.value || undefined })} className={cn(fieldClass, "sm:w-[130px]")}>
              <option value="">Any language</option>
              {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
            <select value={filters.status || ""} onChange={(e) => update({ status: e.target.value || undefined })} className={cn(fieldClass, "sm:w-[160px]")}>
              <option value="">Any analysis status</option>
              {["pending", "processing", "analyzed", "failed"].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="h-3 w-3" /> Clear ({activeCount})
              </button>
            )}
          </div>
        </div>

        {data.isLoading ? (
          <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading feedback…
          </div>
        ) : data.error ? (
          <p className="px-5 py-12 text-center text-sm text-red-600">{data.error.message}</p>
        ) : !data.data?.items.length ? (
          <EmptyState
            icon={Inbox}
            title="No feedback matches these filters"
            description="Try widening the date range or clearing a filter."
            action={<Button size="sm" variant="outline" onClick={clearAll}>Clear filters</Button>}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/20 text-left text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    <th className="px-4 py-2.5 font-semibold">Reference</th>
                    <th className="px-4 py-2.5 font-semibold">Feedback</th>
                    <th className="hidden px-4 py-2.5 font-semibold lg:table-cell">Category</th>
                    <th className="hidden px-4 py-2.5 font-semibold xl:table-cell">Location</th>
                    <th className="hidden px-4 py-2.5 font-semibold md:table-cell">Sentiment</th>
                    <th className="px-4 py-2.5 font-semibold">Severity</th>
                    <th className="hidden px-4 py-2.5 font-semibold sm:table-cell">Status</th>
                    <th className="hidden px-4 py-2.5 text-right font-semibold lg:table-cell">Submitted</th>
                  </tr>
                </thead>
                <tbody>
                  {data.data.items.map((item) => (
                    <tr
                      key={item.id}
                      className="group border-b border-border/60 transition-colors last:border-0 hover:bg-muted/40"
                    >
                      <td className="whitespace-nowrap px-4 py-3">
                        <Link
                          to="/feedback/$id"
                          params={{ id: item.id }}
                          className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary"
                        >
                          {item.reference}
                        </Link>
                      </td>
                      <td className="max-w-[380px] px-4 py-3">
                        <Link to="/feedback/$id" params={{ id: item.id }} className="block">
                          <span className="line-clamp-2 text-[13px] leading-snug text-foreground">{item.text}</span>
                          <span className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                            {item.issue_count} issue{item.issue_count === 1 ? "" : "s"} · {item.submitter}
                            {item.visibility === "restricted" && (
                              <span className="inline-flex items-center gap-0.5 text-red-600 dark:text-red-400">
                                <ShieldAlert className="h-3 w-3" /> restricted
                              </span>
                            )}
                          </span>
                        </Link>
                      </td>
                      <td className="hidden px-4 py-3 text-xs text-muted-foreground lg:table-cell">
                        {item.category || "—"}
                      </td>
                      <td className="hidden px-4 py-3 text-xs text-muted-foreground xl:table-cell">{item.location}</td>
                      <td className="hidden px-4 py-3 md:table-cell"><StatusBadge kind="sentiment" value={item.sentiment} /></td>
                      <td className="px-4 py-3"><StatusBadge kind="severity" value={item.severity} /></td>
                      <td className="hidden px-4 py-3 sm:table-cell"><StatusBadge kind="ticket" value={item.status} /></td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-right text-[11px] text-muted-foreground lg:table-cell">
                        {formatDate(item.submitted_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col items-center justify-between gap-2 border-t border-border bg-muted/20 px-4 py-3 text-xs text-muted-foreground sm:flex-row">
              <span>
                <span className="font-medium text-foreground">{data.data.total}</span> record
                {data.data.total === 1 ? "" : "s"} · page {data.data.page} of {data.data.pages}
              </span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </Button>
                <Button size="sm" variant="outline" disabled={page >= data.data.pages} onClick={() => setPage((p) => p + 1)}>
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}