import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlarmClock, Flame, LayoutGrid, List, Loader2, Search, TicketCheck } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import StatusBadge from "@/components/app/StatusBadge";
import EmptyState from "@/components/app/EmptyState";
import StatCard from "@/components/app/StatCard";
import { Button } from "@/components/ui/button";
import { listTickets } from "@/lib/fns/workspace";
import { escalateOverdueTickets, updateTicket } from "@/lib/fns/feedback";
import { usePermissions, useWorkspace } from "@/lib/WorkspaceContext";
import { TICKET_STATUSES, formatDate } from "@/lib/ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/tickets/")({
  head: () => ({ meta: [{ title: "Action tickets · POINTERS" }] }),
  component: TicketsPage,
});

const KANBAN_COLUMNS = [
  "Open",
  "Assigned",
  "In Progress",
  "On Hold",
  "Reopened",
  "Escalated",
  "Resolved",
  "Verified",
  "Closed",
];

const columnTones = {
  Open: "bg-amber-500",
  Assigned: "bg-indigo-500",
  "In Progress": "bg-blue-500",
  "On Hold": "bg-slate-400",
  Reopened: "bg-orange-500",
  Escalated: "bg-red-500",
  Resolved: "bg-emerald-500",
  Verified: "bg-teal-500",
  Closed: "bg-slate-300 dark:bg-slate-600",
};

const severityEdge = {
  Critical: "border-l-red-500",
  High: "border-l-orange-500",
  Medium: "border-l-amber-400",
  Low: "border-l-emerald-500",
};

function TicketsPage() {
  const { org } = useWorkspace();
  const { canManageTickets, isManager } = usePermissions();
  const queryClient = useQueryClient();
  const [view, setView] = useState("board");
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState({});

  const tickets = useQuery({
    queryKey: ["tickets", org?.id, filters, q],
    queryFn: () => listTickets({ data: { filters, q: q || undefined } }),
    enabled: Boolean(org?.id),
  });

  const move = useMutation({
    mutationFn: ({ id, status }) => updateTicket({ data: { id, status } }),
    onSuccess: () => {
      toast.success("Ticket updated");
      tickets.refetch();
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) => toast.error(error.message || "Could not update the ticket"),
  });

  const escalate = useMutation({
    mutationFn: () => escalateOverdueTickets({ data: {} }),
    onSuccess: (result) => {
      toast.success(
        result.escalated
          ? `${result.escalated} overdue ticket${result.escalated === 1 ? "" : "s"} escalated`
          : "Nothing is overdue right now"
      );
      tickets.refetch();
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) => toast.error(error.message || "Could not escalate overdue tickets"),
  });

  const items = tickets.data || [];
  const openStatuses = ["Open", "Assigned", "In Progress", "Reopened", "Escalated", "On Hold"];
  const overdue = items.filter((t) => openStatuses.includes(t.status) && t.due_date && new Date(t.due_date) < new Date());

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Resolution board"
        title="Action tickets"
        description="Every complaint that needs work, with an owner, a deadline and a full audit trail."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isManager && (
              <Button size="sm" variant="outline" onClick={() => escalate.mutate()} disabled={escalate.isPending}>
                {escalate.isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Flame className="mr-1.5 h-3.5 w-3.5" />
                )}
                Escalate overdue
              </Button>
            )}
            <div className="inline-flex rounded-lg border border-border bg-card p-0.5 shadow-sm">
              {[
                { key: "board", label: "Board", icon: LayoutGrid },
                { key: "table", label: "Table", icon: List },
              ].map((option) => (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setView(option.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
                    view === option.key
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <option.icon className="h-3.5 w-3.5" /> {option.label}
                </button>
              ))}
            </div>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total tickets" value={items.length} icon={TicketCheck} tone="primary" sub="in this view" />
        <StatCard label="Open" value={items.filter((t) => openStatuses.includes(t.status)).length} icon={LayoutGrid} tone="warning" sub="not yet resolved" />
        <StatCard label="Overdue" value={overdue.length} icon={AlarmClock} tone="danger" sub="past the due date" />
        <StatCard label="Verified" value={items.filter((t) => t.status === "Verified").length} icon={TicketCheck} tone="success" sub="checked and closed off" />
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-card sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search ticket number, title or feedback reference"
            className="h-9 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm text-foreground shadow-sm outline-none transition-all placeholder:text-muted-foreground focus:border-primary/40 focus:ring-2 focus:ring-primary/15"
          />
        </div>
        <select value={filters.status || ""} onChange={(e) => setFilters({ ...filters, status: e.target.value || undefined })} className="sm:w-[150px]">
          <option value="">Any status</option>
          {TICKET_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={filters.department_id || ""} onChange={(e) => setFilters({ ...filters, department_id: e.target.value || undefined })} className="sm:w-[180px]">
          <option value="">All departments</option>
          {(org?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <select value={filters.severity || ""} onChange={(e) => setFilters({ ...filters, severity: e.target.value || undefined })} className="sm:w-[140px]">
          <option value="">All severities</option>
          {["Low", "Medium", "High", "Critical"].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {tickets.isLoading ? (
        <div className="flex items-center justify-center rounded-xl border border-border bg-card py-24 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading tickets…
        </div>
      ) : !items.length ? (
        <div className="rounded-xl border border-border bg-card">
          <EmptyState
            icon={TicketCheck}
            title="No action tickets yet"
            description="Create one from an AI issue, or submit feedback with a high-priority complaint."
            action={<Button asChild size="sm"><Link to="/issues">Open issue management</Link></Button>}
          />
        </div>
      ) : view === "table" ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/20 text-left text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  <th className="px-4 py-2.5 font-semibold">Ticket</th>
                  <th className="hidden px-4 py-2.5 font-semibold lg:table-cell">Department</th>
                  <th className="px-4 py-2.5 font-semibold">Severity</th>
                  <th className="hidden px-4 py-2.5 font-semibold sm:table-cell">Priority</th>
                  <th className="hidden px-4 py-2.5 font-semibold xl:table-cell">Owner</th>
                  <th className="hidden px-4 py-2.5 font-semibold md:table-cell">Due</th>
                  <th className="px-4 py-2.5 font-semibold">Escalation</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {items.map((ticket) => (
                  <tr key={ticket.id} className="group border-b border-border/60 transition-colors last:border-0 hover:bg-muted/40">
                    <td className="max-w-[320px] px-4 py-3">
                      <Link to="/tickets/$id" params={{ id: ticket.id }} className="block">
                        <span className="font-mono text-[11px] text-muted-foreground">{ticket.ticket_number}</span>
                        <span className="mt-0.5 block truncate text-[13px] font-medium text-foreground group-hover:text-primary">{ticket.title}</span>
                        <span className="text-[11px] text-muted-foreground">{ticket.location}</span>
                      </Link>
                    </td>
                    <td className="hidden px-4 py-3 text-xs text-muted-foreground lg:table-cell">{ticket.department}</td>
                    <td className="px-4 py-3"><StatusBadge kind="severity" value={ticket.severity} /></td>
                    <td className="hidden px-4 py-3 sm:table-cell">
                      <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-primary">{ticket.priority_score}</span>
                    </td>
                    <td className="hidden px-4 py-3 text-xs text-muted-foreground xl:table-cell">{ticket.owner_name || "Unassigned"}</td>
                    <td className="hidden px-4 py-3 md:table-cell">
                      <span className={cn("text-[11px]", ticket.overdue ? "font-semibold text-red-600 dark:text-red-400" : "text-muted-foreground")}>
                        {ticket.overdue && <AlarmClock className="mr-1 inline h-3 w-3" />}
                        {formatDate(ticket.due_date)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-[11px] font-semibold text-foreground">L{ticket.escalation_level || 0}</span>
                      {ticket.escalation_reason && (
                        <span className="mt-0.5 block max-w-[180px] truncate text-[10px] text-muted-foreground">{ticket.escalation_reason}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {canManageTickets ? (
                        <select
                          value={ticket.status}
                          onChange={(event) => move.mutate({ id: ticket.id, status: event.target.value })}
                          className="h-7 w-[130px] text-[11px]"
                        >
                          {TICKET_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                        </select>
                      ) : (
                        <StatusBadge kind="ticket" value={ticket.status} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-3">
          {KANBAN_COLUMNS.map((column) => {
            const columnTickets = items.filter((ticket) => ticket.status === column);
            return (
              <div
                key={column}
                className="flex w-[272px] shrink-0 snap-start flex-col rounded-xl border border-border bg-muted/40 dark:bg-muted/20"
              >
                <div className="flex items-center gap-2 border-b border-border/70 px-3 py-2.5">
                  <span className={cn("h-2 w-2 rounded-full", columnTones[column])} />
                  <p className="text-xs font-semibold text-foreground">{column}</p>
                  <span className="ml-auto rounded-full bg-background px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground shadow-sm">
                    {columnTickets.length}
                  </span>
                </div>
                <div className="scrollbar-thin max-h-[calc(100vh-24rem)] min-h-[120px] space-y-2 overflow-y-auto p-2">
                  {columnTickets.map((ticket) => (
                    <div
                      key={ticket.id}
                      className={cn(
                        "rounded-lg border border-border border-l-[3px] bg-card p-2.5 shadow-card transition-all duration-150 hover:-translate-y-0.5 hover:shadow-lift",
                        severityEdge[ticket.severity] || "border-l-border"
                      )}
                    >
                      <Link to="/tickets/$id" params={{ id: ticket.id }} className="block">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] text-muted-foreground">{ticket.ticket_number}</span>
                          <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-primary">
                            {ticket.priority_score}
                          </span>
                        </div>
                        <span className="mt-1 line-clamp-2 block text-xs font-medium leading-snug text-foreground">
                          {ticket.title}
                        </span>
                      </Link>
                      <div className="mt-2 flex items-center justify-between gap-1">
                        <StatusBadge kind="severity" value={ticket.severity} />
                        {ticket.overdue && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-red-600 dark:text-red-400">
                            <AlarmClock className="h-3 w-3" /> overdue
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 truncate text-[10px] text-muted-foreground">
                        {ticket.department} · {ticket.owner_name || "Unassigned"}
                      </p>
                      {canManageTickets && (
                        <select
                          value={ticket.status}
                          onChange={(event) => move.mutate({ id: ticket.id, status: event.target.value })}
                          className="mt-2 h-7 w-full text-[10px]"
                        >
                          {TICKET_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                        </select>
                      )}
                    </div>
                  ))}
                  {!columnTickets.length && (
                    <div className="rounded-lg border border-dashed border-border/70 py-6 text-center text-[10px] text-muted-foreground">
                      Nothing here
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}