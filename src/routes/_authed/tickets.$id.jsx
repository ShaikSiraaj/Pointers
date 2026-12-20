import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Clock, Loader2, MessageSquare, RotateCcw, Send, ShieldCheck, UserCog } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import StatusBadge from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getTicket } from "@/lib/fns/workspace";
import { addTicketComment, updateTicket } from "@/lib/fns/feedback";
import { usePermissions } from "@/lib/WorkspaceContext";
import { TICKET_STATUSES, formatDate, relativeTime } from "@/lib/ui";

export const Route = createFileRoute("/_authed/tickets/$id")({
  head: () => ({ meta: [{ title: "Ticket · POINTERS" }] }),
  component: TicketDetailPage,
});

function TicketDetailPage() {
  const { id } = Route.useParams();
  const { canManageTickets, isManager, membership } = usePermissions();
  const queryClient = useQueryClient();
  const [comment, setComment] = useState("");
  const [notes, setNotes] = useState("");
  const [owner, setOwner] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [rootCause, setRootCause] = useState("");
  const [holdReason, setHoldReason] = useState("");
  const [escalationReason, setEscalationReason] = useState("");
  const [impact, setImpact] = useState({
    estimated_customers_affected: "",
    affected_branch_count: "",
    business_hours_disrupted: "",
    impact_source: "",
    financial_exposure: "",
    financial_exposure_source: "",
  });

  const ticket = useQuery({
    queryKey: ["ticket", id],
    queryFn: () => getTicket({ data: { id } }),
    enabled: Boolean(id),
  });

  const update = useMutation({
    mutationFn: (payload) => updateTicket({ data: { id, ...payload } }),
    onSuccess: (result) => {
      if (result.customerEmail?.status === "sent") {
        toast.success("Ticket resolved; the email server accepted the customer email.");
      } else if (result.customerEmail?.status === "failed") {
        toast.error(`Ticket resolved, but the customer email was not sent. ${result.customerEmail.reason}`);
      } else if (result.customerEmail?.status === "skipped") {
        toast.error(`Ticket resolved, but no customer email was sent. ${result.customerEmail.reason}`);
      } else {
        toast.success("Ticket updated");
      }
      ticket.refetch();
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) => toast.error(error.message || "Could not update the ticket"),
  });

  const addComment = useMutation({
    mutationFn: () => addTicketComment({ data: { ticketId: id, body: comment } }),
    onSuccess: () => {
      setComment("");
      toast.success("Comment added");
      ticket.refetch();
    },
    onError: (error) => toast.error(error.message || "Could not add the comment"),
  });

  if (ticket.isLoading) {
    return <div className="flex items-center justify-center py-24 text-sm text-muted-foreground"><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading ticket…</div>;
  }
  if (ticket.error) {
    return <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-6 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">{ticket.error.message}</div>;
  }

  const { ticket: t, comments, departments, feedback, issue, proof = [], restricted } = ticket.data;
  const overdue = !["Resolved", "Verified", "Closed"].includes(t.status) && t.due_date && new Date(t.due_date) < new Date();
  const isResolver = Boolean(t.resolved_by_email) && t.resolved_by_email === membership?.user_email;
  const canVerify = isManager && !isResolver && Boolean(t.resolution_notes) && t.status === "Resolved";
  const noteDraft = notes || t.resolution_notes || "";

  return (
    <div className="space-y-5">
      <Link to="/tickets" className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to tickets
      </Link>

      <PageHeader
        title={t.title}
        description={`${t.ticket_number} · ${t.department_name || "Unassigned department"} · ${t.location ? "" : ""}raised ${formatDate(t.created_at, true)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge kind="severity" value={t.severity} />
            <StatusBadge kind="ticket" value={t.status} />
            {overdue && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300">Overdue</span>}
          </div>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Priority score</p>
                <p className="mt-0.5 font-heading text-lg font-semibold text-primary">{t.priority_score || "—"}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Owner</p>
                <p className="mt-0.5 font-medium">{t.owner_name || "Unassigned"}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Due</p>
                <p className={`mt-0.5 font-medium ${overdue ? "text-red-600 dark:text-red-400" : ""}`}>{formatDate(t.due_date)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Escalation</p>
                <p className="mt-0.5 font-medium">L{t.escalation_level || 0}</p>
                {t.acknowledged_at
                  ? <p className="text-[10px] text-muted-foreground">Acknowledged</p>
                  : ["Critical", "High"].includes(t.severity) && <p className="text-[10px] text-amber-600">Not acknowledged</p>}
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Verification</p>
                <p className="mt-0.5 font-medium">{t.verification_status || "Pending"}</p>
                {t.resolved_by_name && (
                  <p className="mt-0.5 text-[10px] text-muted-foreground">Resolved by {t.resolved_by_name}</p>
                )}
              </div>
            </div>
            <div className="mt-4 grid gap-2 border-t border-border pt-3 sm:grid-cols-2 xl:grid-cols-4">
              <p className="text-xs"><span className="text-muted-foreground">Customers affected: </span>{t.estimated_customers_affected ?? "Unknown"}</p>
              <p className="text-xs"><span className="text-muted-foreground">Branches affected: </span>{t.affected_branch_count ?? "Unknown"}</p>
              <p className="text-xs"><span className="text-muted-foreground">Business hours disrupted: </span>{t.business_hours_disrupted ?? "Unknown"}</p>
              <p className="text-xs"><span className="text-muted-foreground">Financial exposure: </span>{t.financial_exposure == null ? "Unknown" : t.financial_exposure}</p>
              {(t.impact_source || t.financial_exposure_source) && (
                <p className="text-[10px] text-muted-foreground sm:col-span-2 xl:col-span-4">
                  Data source: {[t.impact_source, t.financial_exposure_source].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>

            {(t.escalation_reason || t.escalated_to) && (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 dark:border-amber-500/30 dark:bg-amber-500/10">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">Escalation status</p>
                {t.escalation_reason && <p className="mt-0.5 text-xs">{t.escalation_reason}</p>}
                {t.escalated_to && <p className="mt-1 text-[10px] text-muted-foreground">Recipients: {t.escalated_to}</p>}
              </div>
            )}

            <div className="mt-4 border-t border-border pt-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">What was reported</p>
              <p className="mt-1 text-sm leading-relaxed text-foreground">{t.description || "No description recorded."}</p>
              {t.recommended_action && (
                <div className="mt-3 rounded-lg bg-primary/5 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">AI recommended action</p>
                  <p className="mt-0.5 text-xs text-foreground">{t.recommended_action}</p>
                </div>
              )}
              {feedback && (
                <div className="mt-3 rounded-lg bg-muted/60 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Original feedback</p>
                  <p className="mt-0.5 text-xs text-foreground">{feedback.text}</p>
                  <Link to="/feedback/$id" params={{ id: feedback.id }} className="mt-1 inline-block font-mono text-[10px] text-primary">
                    {feedback.reference} · {feedback.language}
                  </Link>
                </div>
              )}
              {proof.length > 0 && (
                <div className="mt-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">Similar feedback proof</p>
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">{proof.length} reports</span>
                  </div>
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    These reports share the same department and branch and triggered this ticket.
                  </p>
                  <ul className="mt-2 space-y-2">
                    {proof.map((record) => (
                      <li key={record.id} className="rounded-md border border-border bg-card px-3 py-2">
                        <p className="text-xs leading-relaxed text-foreground">{record.text}</p>
                        <Link to="/feedback/$id" params={{ id: record.id }} className="mt-1 inline-block font-mono text-[10px] text-primary">
                          {record.reference}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {restricted && (
                <p className="mt-2 text-[11px] text-red-600 dark:text-red-400">
                  This ticket is linked to restricted feedback. Only authorised personnel can open the original record.
                </p>
              )}
            </div>

            {t.resolution_notes && (
              <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Resolution notes</p>
                <p className="mt-0.5 text-xs text-emerald-900 dark:text-emerald-200">{t.resolution_notes}</p>
                {t.resolution_date && <p className="mt-1 text-[10px] text-emerald-700/70 dark:text-emerald-300/70">Resolved {formatDate(t.resolution_date, true)}</p>}
              </div>
            )}
          </div>

          {canManageTickets && (
            <div className="rounded-xl border border-border bg-card p-5">
              <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold">
                <UserCog className="h-4 w-4 text-primary" /> Work the ticket
              </h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Move to status</span>
                  <select
                    value={t.status}
                    onChange={(event) => update.mutate({ status: event.target.value })}
                    className="h-9 rounded-lg border border-border bg-background px-2 text-xs"
                  >
                    {TICKET_STATUSES.filter((status) => status !== "Escalated" || status === t.status).map((status) => <option key={status} value={status}>{status}</option>)}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Department</span>
                  <select
                    value={t.department_id || ""}
                    onChange={(event) => update.mutate({ department_id: event.target.value })}
                    className="h-9 rounded-lg border border-border bg-background px-2 text-xs"
                  >
                    {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
                  </select>
                </label>
                <div className="flex gap-2">
                  <Input placeholder="Owner email" value={owner} onChange={(event) => setOwner(event.target.value)} className="h-9 text-xs" />
                  <Button size="sm" variant="outline" onClick={() => update.mutate({ owner_email: owner, owner_name: owner })} disabled={!owner}>
                    Assign
                  </Button>
                </div>
                <div className="flex gap-2">
                  <Input
                    type="date"
                    value={dueDate || (t.due_date ? String(t.due_date).slice(0, 10) : "")}
                    onChange={(event) => setDueDate(event.target.value)}
                    className="h-9 text-xs"
                  />
                  <Button size="sm" variant="outline" onClick={() => update.mutate({ due_date: new Date(dueDate).toISOString() })} disabled={!dueDate}>
                    Set due
                  </Button>
                </div>
                {!t.acknowledged_at && (
                  <Button size="sm" variant="outline" onClick={() => update.mutate({ acknowledged: true })} disabled={update.isPending}>
                    Acknowledge ticket
                  </Button>
                )}
                <div className="flex gap-2">
                  <Input placeholder="On hold reason" value={holdReason} onChange={(event) => setHoldReason(event.target.value)} className="h-9 text-xs" />
                  <Button size="sm" variant="outline" onClick={() => update.mutate({ status: "On Hold", hold_reason: holdReason })} disabled={!holdReason}>
                    Put on hold
                  </Button>
                </div>
              </div>
              <div className="mt-4 rounded-lg border border-border p-3">
                <p className="text-xs font-semibold">Measured business impact</p>
                <p className="mt-1 text-[10px] text-muted-foreground">Leave unsupported values blank. No financial loss is inferred from feedback text.</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {[
                    ["estimated_customers_affected", "Customers affected", "number"],
                    ["affected_branch_count", "Branches affected", "number"],
                    ["business_hours_disrupted", "Business hours disrupted", "number"],
                    ["financial_exposure", "Financial exposure (business-supplied)", "number"],
                  ].map(([field, label, type]) => (
                    <label key={field} className="flex flex-col gap-1">
                      <span className="text-[10px] text-muted-foreground">{label}</span>
                      <Input
                        type={type}
                        min="0"
                        step={field === "business_hours_disrupted" || field === "financial_exposure" ? "0.01" : "1"}
                        value={impact[field] !== "" ? impact[field] : t[field] ?? ""}
                        onChange={(event) => setImpact((current) => ({ ...current, [field]: event.target.value }))}
                        className="h-8 text-xs"
                      />
                    </label>
                  ))}
                  <Input
                    placeholder="Source for operational figures"
                    value={impact.impact_source || t.impact_source || ""}
                    onChange={(event) => setImpact((current) => ({ ...current, impact_source: event.target.value }))}
                    className="h-8 text-xs"
                  />
                  <Input
                    placeholder="Source for financial figure"
                    value={impact.financial_exposure_source || t.financial_exposure_source || ""}
                    onChange={(event) => setImpact((current) => ({ ...current, financial_exposure_source: event.target.value }))}
                    className="h-8 text-xs"
                  />
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-2"
                  disabled={update.isPending}
                  onClick={() => {
                    const payload = {};
                    for (const field of [
                      "estimated_customers_affected",
                      "affected_branch_count",
                      "business_hours_disrupted",
                      "financial_exposure",
                    ]) {
                      if (impact[field] !== "") payload[field] = Number(impact[field]);
                    }
                    for (const field of ["impact_source", "financial_exposure_source"]) {
                      if (impact[field].trim()) payload[field] = impact[field].trim();
                    }
                    update.mutate(payload);
                  }}
                >
                  Save impact evidence
                </Button>
              </div>

              <div className="mt-3">
                {(t.escalation_level || 0) >= 3 && (
                  <div className="mb-3">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Required root-cause note</span>
                    <Textarea
                      rows={2}
                      value={rootCause || t.root_cause_note || ""}
                      onChange={(event) => setRootCause(event.target.value)}
                      placeholder="Document the verified root cause."
                      className="mt-1 text-xs"
                    />
                  </div>
                )}
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Resolution notes</span>
                <Textarea
                  rows={3}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="What was actually done? Include evidence the manager can verify."
                  className="mt-1 text-xs"
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => update.mutate({
                      resolution_notes: notes || t.resolution_notes,
                      root_cause_note: rootCause || t.root_cause_note || "",
                      status: "Resolved",
                    })}
                    disabled={
                      noteDraft.trim().length < 10 ||
                      ((t.escalation_level || 0) >= 3 && (rootCause || t.root_cause_note || "").trim().length < 10) ||
                      update.isPending
                    }
                  >
                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Mark resolved
                  </Button>
                  {canVerify && (
                    <Button size="sm" variant="outline" onClick={() => update.mutate({ verification_status: "Verified" })} disabled={update.isPending}>
                      <ShieldCheck className="mr-1.5 h-3.5 w-3.5" /> Verify resolution
                    </Button>
                  )}
                  {canVerify && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => update.mutate({ verification_status: "Rejected", comment: "Resolution rejected — work reopened" })}
                      disabled={update.isPending}
                    >
                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reject &amp; reopen
                    </Button>
                  )}
                  <div className="flex gap-2 sm:col-span-2">
                    <Input
                      placeholder="Measurable reason for escalation"
                      value={escalationReason}
                      onChange={(event) => setEscalationReason(event.target.value)}
                      className="h-9 text-xs"
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => update.mutate({ status: "Escalated", comment: escalationReason })}
                      disabled={update.isPending || escalationReason.trim().length < 10}
                    >
                      Escalate
                    </Button>
                  </div>
                </div>
                {isResolver && (
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    You resolved this ticket — a different manager has to verify it.
                  </p>
                )}
                {!t.resolution_notes && (
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    At least 10 characters of resolution notes are required before marking a ticket resolved.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold">
              <MessageSquare className="h-4 w-4 text-primary" /> Comments ({comments.length})
            </h3>
            <ul className="mt-3 space-y-3">
              {comments.map((item) => (
                <li key={item.id} className="rounded-lg bg-muted/50 px-3 py-2">
                  <p className="text-[11px] font-medium text-foreground">
                    {item.author_name} <span className="font-normal text-muted-foreground">· {relativeTime(item.created_date)}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-foreground">{item.body}</p>
                </li>
              ))}
              {!comments.length && <p className="text-xs text-muted-foreground">No comments yet.</p>}
            </ul>
            {canManageTickets && (
              <div className="mt-3 flex gap-2">
                <Input value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Add a comment for the team" className="h-9 text-xs" />
                <Button size="sm" onClick={() => addComment.mutate()} disabled={!comment || addComment.isPending}>
                  {addComment.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                </Button>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold">
              <Clock className="h-4 w-4 text-primary" /> Audit history
            </h3>
            <ol className="mt-3 space-y-3">
              {(t.history || []).map((entry, index) => (
                <li key={index} className="relative border-l border-border pl-3">
                  <span className="absolute -left-1 top-1.5 h-2 w-2 rounded-full bg-primary" />
                  <p className="text-xs font-medium text-foreground">{entry.action}</p>
                  {entry.note && <p className="text-[11px] text-muted-foreground">{entry.note}</p>}
                  <p className="text-[10px] text-muted-foreground">{entry.by} · {formatDate(entry.at, true)}</p>
                </li>
              ))}
              {!t.history?.length && <p className="text-xs text-muted-foreground">No history recorded.</p>}
            </ol>
          </div>

          {issue && (
            <div className="rounded-xl border border-border bg-card p-5">
              <h3 className="text-sm font-semibold">Linked AI issue</h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <StatusBadge kind="severity" value={issue.severity} />
                <StatusBadge kind="sentiment" value={issue.sentiment} />
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{issue.category}</span>
              </div>
              {issue.evidence && <p className="mt-2 text-xs italic text-muted-foreground">“{issue.evidence}”</p>}
              <p className="mt-2 text-[11px] text-muted-foreground">
                Priority {issue.priority_score} · confidence {Math.round((issue.confidence || 0) * 100)}%
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}