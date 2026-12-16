import { Fragment, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Filter, Loader2, Search, TicketCheck } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import StatusBadge from "@/components/app/StatusBadge";
import EmptyState from "@/components/app/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { listIssues } from "@/lib/fns/workspace";
import { createTicket, reviewIssue } from "@/lib/fns/feedback";
import { usePermissions, useWorkspace } from "@/lib/WorkspaceContext";
import { SEVERITIES, formatDate } from "@/lib/ui";

export const Route = createFileRoute("/_authed/issues")({
  head: () => ({ meta: [{ title: "Issue management · POINTERS" }] }),
  component: IssuesPage,
});

function IssuesPage() {
  const { org } = useWorkspace();
  const { isStaff, isManager } = usePermissions();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({});
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState("");
  const [reviewId, setReviewId] = useState("");
  const [reviewDraft, setReviewDraft] = useState({});

  const issues = useQuery({
    queryKey: ["issues", org?.id, filters, q],
    queryFn: () => listIssues({ data: { filters, q: q || undefined } }),
    enabled: Boolean(org?.id),
  });

  const ticket = useMutation({
    mutationFn: (issueId) => createTicket({ data: { issueId } }),
    onSuccess: (result) => {
      toast.success(`Ticket ${result.ticket_number} created`);
      issues.refetch();
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) => toast.error(error.message || "Could not create the ticket"),
    onSettled: () => setBusyId(""),
  });
  const review = useMutation({
    mutationFn: (data) => reviewIssue({ data }),
    onSuccess: () => {
      toast.success("AI analysis correction recorded");
      setReviewId("");
      issues.refetch();
    },
    onError: (error) => toast.error(error.message || "Could not save the correction"),
  });

  const items = issues.data || [];
  const open = items.filter((i) => i.status === "Open");
  const critical = items.filter((i) => i.severity === "Critical");

  return (
    <div className="space-y-5">
      <PageHeader
        title="Issue management"
        description="Every issue extracted from feedback, with its severity, priority score and responsible department."
      />

      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { label: "Total issues", value: items.length },
          { label: "Unticketed", value: open.length },
          { label: "Critical", value: critical.length },
          { label: "Ticketed", value: items.filter((i) => i.status === "Ticketed").length },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border border-border bg-card px-4 py-3">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{stat.label}</p>
            <p className="mt-1 font-heading text-xl font-semibold">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Search category or evidence"
              className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <select value={filters.severity || ""} onChange={(e) => setFilters({ ...filters, severity: e.target.value || undefined })} className="h-9 rounded-lg border border-border bg-background px-2 text-xs">
              <option value="">All severities</option>
              {SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={filters.department_id || ""} onChange={(e) => setFilters({ ...filters, department_id: e.target.value || undefined })} className="h-9 rounded-lg border border-border bg-background px-2 text-xs">
              <option value="">All departments</option>
              {(org?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <select value={filters.status || ""} onChange={(e) => setFilters({ ...filters, status: e.target.value || undefined })} className="h-9 rounded-lg border border-border bg-background px-2 text-xs">
              <option value="">Any status</option>
              {["Open", "Ticketed", "Dismissed"].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {issues.isLoading ? (
          <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading issues…
          </div>
        ) : !items.length ? (
          <EmptyState icon={Filter} title="No issues match these filters" description="Analyse pending feedback or clear a filter." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">Issue</th>
                  <th className="px-4 py-2.5 font-medium">Reference</th>
                  <th className="px-4 py-2.5 font-medium">Department</th>
                  <th className="px-4 py-2.5 font-medium">Sentiment</th>
                  <th className="px-4 py-2.5 font-medium">Severity</th>
                  <th className="px-4 py-2.5 font-medium">Priority</th>
                  <th className="px-4 py-2.5 font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((issue) => (
                  <Fragment key={issue.id}>
                  <tr className="border-b border-border/70 last:border-0 hover:bg-muted/40">
                    <td className="max-w-[280px] px-4 py-3">
                      <p className="text-sm font-medium text-foreground">{issue.category}</p>
                      <p className="text-[11px] text-muted-foreground">{issue.subcategory} · {issue.location}</p>
                      {issue.theme_label && <p className="text-[10px] text-muted-foreground">Theme: {issue.theme_label} · {Math.round((issue.theme_confidence || 0) * 100)}%</p>}
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">{issue.evidence}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Link to="/feedback/$id" params={{ id: issue.feedback_id }} className="font-mono text-[11px] text-primary">
                        {issue.reference}
                      </Link>
                      <p className="text-[10px] text-muted-foreground">{formatDate(issue.submitted_at)}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{issue.department}</td>
                    <td className="px-4 py-3"><StatusBadge kind="sentiment" value={issue.sentiment} /></td>
                    <td className="px-4 py-3"><StatusBadge kind="severity" value={issue.severity} /></td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary">{issue.priority_score}</span>
                    </td>
                    <td className="px-4 py-3">
                      {issue.ticket_id ? (
                        <Link to="/tickets/$id" params={{ id: issue.ticket_id }} className="inline-flex items-center gap-1 text-[11px] font-medium text-primary">
                          <TicketCheck className="h-3.5 w-3.5" /> Ticket
                        </Link>
                      ) : isStaff && issue.actionable ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={ticket.isPending && busyId === issue.id}
                          onClick={() => {
                            setBusyId(issue.id);
                            ticket.mutate(issue.id);
                          }}
                        >
                          {ticket.isPending && busyId === issue.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Create ticket"}
                        </Button>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">{issue.actionable ? "Not ticketed" : "Informational"}</span>
                      )}
                      {isManager && (
                        <button
                          type="button"
                          className="mt-1 block text-[10px] font-medium text-primary"
                          onClick={() => {
                            setReviewId((current) => current === issue.id ? "" : issue.id);
                            setReviewDraft({
                              category: issue.category,
                              subcategory: issue.subcategory,
                              severity: issue.severity,
                              evidence: issue.evidence,
                              recommended_action: issue.recommended_action,
                              theme_label: issue.theme_label || "",
                              theme_review_status: issue.theme_review_status === "rejected" ? "rejected" : "approved",
                              reason: "",
                            });
                          }}
                        >
                          {reviewId === issue.id ? "Close review" : "Review AI analysis"}
                        </button>
                      )}
                    </td>
                  </tr>
                  {reviewId === issue.id && isManager && (
                    <tr className="border-b border-border bg-muted/20">
                      <td colSpan={7} className="px-4 py-4">
                        <div className="grid gap-3 md:grid-cols-2">
                          <label className="space-y-1 text-xs">
                            <span>Category</span>
                            <select
                              value={reviewDraft.category || ""}
                              onChange={(event) => setReviewDraft({ ...reviewDraft, category: event.target.value })}
                              className="h-9 w-full rounded-lg border border-border bg-background px-2"
                            >
                              {(org?.categories || []).filter((category) => category.active !== false).map((category) => (
                                <option key={category.id} value={category.name}>{category.name}</option>
                              ))}
                            </select>
                          </label>
                          <label className="space-y-1 text-xs">
                            <span>Severity</span>
                            <select value={reviewDraft.severity || ""} onChange={(event) => setReviewDraft({ ...reviewDraft, severity: event.target.value })} className="h-9 w-full rounded-lg border border-border bg-background px-2">
                              {SEVERITIES.map((severity) => <option key={severity} value={severity}>{severity}</option>)}
                            </select>
                          </label>
                          <label className="space-y-1 text-xs">
                            <span>Canonical theme</span>
                            <Input value={reviewDraft.theme_label || ""} onChange={(event) => setReviewDraft({ ...reviewDraft, theme_label: event.target.value })} className="h-9 text-xs" />
                          </label>
                          <label className="space-y-1 text-xs">
                            <span>Theme grouping review</span>
                            <select
                              value={reviewDraft.theme_review_status || "approved"}
                              onChange={(event) => setReviewDraft({ ...reviewDraft, theme_review_status: event.target.value })}
                              className="h-9 w-full rounded-lg border border-border bg-background px-2"
                            >
                              <option value="approved">Approve for cross-branch grouping</option>
                              <option value="rejected">Reject this grouping candidate</option>
                            </select>
                          </label>
                          <label className="space-y-1 text-xs">
                            <span>Immediate action</span>
                            <Input value={reviewDraft.recommended_action || ""} onChange={(event) => setReviewDraft({ ...reviewDraft, recommended_action: event.target.value })} className="h-9 text-xs" />
                          </label>
                          <label className="space-y-1 text-xs md:col-span-2">
                            <span>Evidence excerpt (must match the source feedback)</span>
                            <Textarea rows={2} value={reviewDraft.evidence || ""} onChange={(event) => setReviewDraft({ ...reviewDraft, evidence: event.target.value })} className="text-xs" />
                          </label>
                          <label className="space-y-1 text-xs md:col-span-2">
                            <span>Correction reason</span>
                            <Input value={reviewDraft.reason || ""} onChange={(event) => setReviewDraft({ ...reviewDraft, reason: event.target.value })} className="h-9 text-xs" />
                          </label>
                        </div>
                        <Button
                          size="sm"
                          className="mt-3"
                          disabled={review.isPending}
                          onClick={() => review.mutate({ issueId: issue.id, ...reviewDraft })}
                        >
                          {review.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                          Save correction
                        </Button>
                      </td>
                    </tr>
                  )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}