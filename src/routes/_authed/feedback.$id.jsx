import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Brain,
  Building2,
  CalendarClock,
  Loader2,
  MessageSquare,
  ShieldAlert,
  TicketCheck,
  UserRound,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import StatusBadge from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { getFeedbackDetail } from "@/lib/fns/workspace";
import { analyzeFeedback, createTicket, routeIssue } from "@/lib/fns/feedback";
import { usePermissions, useWorkspace } from "@/lib/WorkspaceContext";
import { formatDate, relativeTime } from "@/lib/ui";

export const Route = createFileRoute("/_authed/feedback/$id")({
  head: () => ({ meta: [{ title: "Feedback detail · POINTERS" }] }),
  component: FeedbackDetailPage,
});

function IssueCard({ issue, departments, canManage, onChanged }) {
  const [departmentId, setDepartmentId] = useState(issue.department_id || "");
  const [severity, setSeverity] = useState(issue.severity);
  const breakdown = issue.priority_breakdown || {};

  const route = useMutation({
    mutationFn: () =>
      routeIssue({ data: { issueId: issue.id, department_id: departmentId, severity } }),
    onSuccess: () => {
      toast.success("Routing updated");
      onChanged();
    },
    onError: (error) => toast.error(error.message || "Could not update routing"),
  });

  const ticket = useMutation({
    mutationFn: () => createTicket({ data: { issueId: issue.id } }),
    onSuccess: (result) => {
      toast.success(`Action ticket ${result.ticket_number} created`);
      onChanged();
    },
    onError: (error) => toast.error(error.message || "Could not create the ticket"),
  });

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">{issue.category}</h3>
            {issue.subcategory && <span className="text-xs text-muted-foreground">· {issue.subcategory}</span>}
            <StatusBadge kind="sentiment" value={issue.sentiment} />
            <StatusBadge kind="severity" value={issue.severity} />
            {issue.status === "Ticketed" && <StatusBadge kind="ticket" value="Ticketed" />}
          </div>
          <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Building2 className="h-3.5 w-3.5" /> {issue.department}
            <span className="mx-1">·</span>
            confidence {Math.round((issue.confidence || 0) * 100)}%
          </p>
        </div>
        <div className="text-right">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Priority</p>
          <p className="font-heading text-xl font-semibold text-primary">{issue.priority_score}</p>
        </div>
      </div>

      {issue.evidence && (
        <blockquote className="mt-3 rounded-lg border-l-2 border-primary/40 bg-muted/50 px-3 py-2 text-xs italic text-muted-foreground">
          “{issue.evidence}”
        </blockquote>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Immediate action</p>
          <p className="mt-1 text-xs leading-relaxed text-foreground">{issue.recommended_action}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Long-term action</p>
          <p className="mt-1 text-xs leading-relaxed text-foreground">
            {issue.long_term_action || "No preventive action suggested."}
          </p>
        </div>
      </div>

      {breakdown.reason && (
        <p className="mt-3 rounded-lg bg-muted/60 px-3 py-2 text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground">Why this score:</span> {breakdown.reason}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-border pt-3">
        {canManage && (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Department</span>
              <select
                value={departmentId}
                onChange={(event) => setDepartmentId(event.target.value)}
                className="h-8 rounded-lg border border-border bg-background px-2 text-xs"
              >
                {departments.map((department) => (
                  <option key={department.id} value={department.id}>{department.name}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Severity</span>
              <select
                value={severity}
                onChange={(event) => setSeverity(event.target.value)}
                className="h-8 rounded-lg border border-border bg-background px-2 text-xs"
              >
                {["Low", "Medium", "High", "Critical"].map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </label>
            <Button size="sm" variant="outline" onClick={() => route.mutate()} disabled={route.isPending}>
              {route.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Save routing"}
            </Button>
          </>
        )}
        {issue.ticket_id ? (
          <Button size="sm" asChild>
            <Link to="/tickets/$id" params={{ id: issue.ticket_id }}>
              <TicketCheck className="mr-1.5 h-3.5 w-3.5" /> Open action ticket
            </Link>
          </Button>
        ) : (
          issue.actionable && (
            <Button size="sm" onClick={() => ticket.mutate()} disabled={ticket.isPending}>
              {ticket.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Wand2 className="mr-1.5 h-3.5 w-3.5" />}
              Create action ticket
            </Button>
          )
        )}
      </div>
    </div>
  );
}

function FeedbackDetailPage() {
  const { id } = Route.useParams();
  const { org } = useWorkspace();
  const { isManager, isStaff } = usePermissions();
  const queryClient = useQueryClient();

  const detail = useQuery({
    queryKey: ["feedback-detail", id],
    queryFn: () => getFeedbackDetail({ data: { id } }),
    enabled: Boolean(id),
  });

  const analyse = useMutation({
    mutationFn: () => analyzeFeedback({ data: { id } }),
    onSuccess: () => {
      toast.success("Analysis complete");
      detail.refetch();
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) => toast.error(error.message || "Analysis failed"),
  });

  const refresh = () => {
    detail.refetch();
    queryClient.invalidateQueries({ queryKey: ["feedback"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  if (detail.isLoading) {
    return <div className="flex items-center justify-center py-24 text-sm text-muted-foreground"><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading feedback…</div>;
  }
  if (detail.error) {
    return <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-6 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">{detail.error.message}</div>;
  }

  const { feedback, issues, tickets, related } = detail.data;

  return (
    <div className="space-y-5">
      <Link to="/feedback" className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to all feedback
      </Link>

      <PageHeader
        title={`Feedback ${feedback.reference}`}
        description={`${feedback.location} · ${feedback.source || "Unknown source"} · submitted ${formatDate(feedback.submitted_at, true)}`}
        actions={
          <>
            {isManager && (
              <Button size="sm" variant="outline" onClick={() => analyse.mutate()} disabled={analyse.isPending}>
                {analyse.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Brain className="mr-1.5 h-4 w-4" />}
                Re-run AI analysis
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge kind="ticket" value={feedback.status} />
              <StatusBadge kind="sentiment" value={feedback.sentiment} />
              <StatusBadge kind="severity" value={feedback.severity} />
              {feedback.visibility === "restricted" && (
                <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                  <ShieldAlert className="h-3 w-3" /> Restricted
                </span>
              )}
              {feedback.rating > 0 && (
                <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">{feedback.rating}/5 rating</span>
              )}
            </div>

            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-foreground">{feedback.text}</p>

            {feedback.translated_text && (
              <div className="mt-3 rounded-lg bg-muted/60 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">English translation</p>
                <p className="mt-1 text-xs leading-relaxed text-foreground">{feedback.translated_text}</p>
              </div>
            )}

            {feedback.summary && (
              <div className="mt-3 rounded-lg border border-primary/20 bg-primary/5 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">AI summary</p>
                <p className="mt-1 text-xs leading-relaxed text-foreground">{feedback.summary}</p>
              </div>
            )}

            {feedback.status === "failed" && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                <p className="font-semibold">Analysis failed</p>
                <p className="mt-0.5">{feedback.analysis_error || "The AI service did not return a valid response."}</p>
                {isManager && (
                  <Button size="sm" variant="outline" className="mt-2" onClick={() => analyse.mutate()}>
                    Retry analysis
                  </Button>
                )}
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs sm:grid-cols-4">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Language</p>
                <p className="mt-0.5 font-medium">{feedback.detected_language || feedback.language || "—"}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Submitted by</p>
                <p className="mt-0.5 font-medium">{feedback.submitter}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Priority score</p>
                <p className="mt-0.5 font-medium">{feedback.priority_score || "—"}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">AI confidence</p>
                <p className="mt-0.5 font-medium">
                  {feedback.confidence ? `${Math.round(feedback.confidence * 100)}%` : "—"}
                </p>
              </div>
            </div>
          </div>

          <div>
            <h2 className="mb-2 text-sm font-semibold">
              Extracted issues <span className="text-muted-foreground">({issues.length})</span>
            </h2>
            <div className="space-y-3">
              {issues.map((issue) => (
                <IssueCard
                  key={issue.id}
                  issue={issue}
                  departments={org?.departments || []}
                  canManage={isManager}
                  onChanged={refresh}
                />
              ))}
              {!issues.length && (
                <div className="rounded-xl border border-border bg-card px-5 py-8 text-center text-sm text-muted-foreground">
                  No issues extracted yet. {isManager ? "Run the AI analysis to extract them." : "A manager can run the analysis."}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="text-sm font-semibold">Action tickets</h3>
            {!tickets.length ? (
              <p className="mt-2 text-xs text-muted-foreground">No ticket raised from this feedback yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {tickets.map((ticket) => (
                  <li key={ticket.id} className="rounded-lg border border-border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <Link to="/tickets/$id" params={{ id: ticket.id }} className="text-sm font-medium hover:text-primary">
                        {ticket.ticket_number}
                      </Link>
                      <StatusBadge kind="ticket" value={ticket.status} />
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{ticket.title}</p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <CalendarClock className="h-3 w-3" /> due {formatDate(ticket.due_date)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="text-sm font-semibold">Related reports</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Same category and location. Repeated reports of one event are not merged — the originals are kept.
            </p>
            {!related.length ? (
              <p className="mt-3 text-xs text-muted-foreground">No related feedback found.</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {related.map((item) => (
                  <li key={item.id}>
                    <Link to="/feedback/$id" params={{ id: item.id }} className="block rounded-lg border border-border p-2.5 hover:border-primary/30">
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] text-muted-foreground">{item.reference}</span>
                        <StatusBadge kind="severity" value={item.severity} />
                      </span>
                      <span className="mt-1 line-clamp-2 block text-xs text-foreground">{item.text}</span>
                      <span className="mt-0.5 block text-[10px] text-muted-foreground">{relativeTime(item.submitted_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold">
              <UserRound className="h-4 w-4 text-primary" /> Submitter contact
            </h3>
            <p className="mt-2 text-xs text-muted-foreground">
              {feedback.is_anonymous
                ? "Submitted anonymously — no contact details are stored."
                : feedback.contact || "No contact details provided."}
            </p>
            <p className="mt-3 inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <MessageSquare className="h-3 w-3" /> {isStaff ? "Staff view" : "Submitter view"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}