import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, Flame, Radar, TicketCheck, TrendingUp } from "lucide-react";
import StatusBadge from "@/components/app/StatusBadge";
import { formatDate } from "@/lib/ui";

export function AlertsPanel({ alerts }) {
  return (
    <div className="rounded-xl border border-border bg-card shadow-card">
      <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
        <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold">
          <Radar className="h-4 w-4 text-red-500" /> Critical &amp; emerging alerts
        </h3>
        <Link to="/emerging" className="text-xs font-medium text-primary">
          Open
        </Link>
      </div>
      {!alerts.length ? (
        <p className="px-4 py-8 text-center text-xs text-muted-foreground">No active alerts. Detection is clear.</p>
      ) : (
        <ul className="divide-y divide-border">
          {alerts.map((alert) => (
            <li key={alert.id} className="px-4 py-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-foreground">{alert.category}</p>
                <StatusBadge kind="severity" value={alert.severity} />
              </div>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{alert.location}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                <span className="font-semibold text-foreground">{alert.current_count}</span> complaints this week vs{" "}
                {alert.baseline_rate} baseline · confidence {Math.round((alert.confidence || 0) * 100)}%
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PriorityQueue({ tickets }) {
  return (
    <div className="rounded-xl border border-border bg-card shadow-card">
      <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
        <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold">
          <Flame className="h-4 w-4 text-orange-500" /> Priority action queue
        </h3>
        <Link to="/tickets" className="text-xs font-medium text-primary">
          All tickets
        </Link>
      </div>
      {!tickets.length ? (
        <p className="px-4 py-8 text-center text-xs text-muted-foreground">No open action tickets.</p>
      ) : (
        <ul className="divide-y divide-border">
          {tickets.map((ticket) => (
            <li key={ticket.id} className="px-4 py-3">
              <Link to="/tickets/$id" params={{ id: ticket.id }} className="group flex items-start justify-between gap-2">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium group-hover:text-primary">{ticket.title}</span>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    {ticket.ticket_number} · {ticket.department}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">Due {formatDate(ticket.due_date)}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary">
                    {ticket.priority_score}
                  </span>
                  <StatusBadge kind="ticket" value={ticket.status} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function RecurringPanel({ items }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <div className="rounded-xl border border-border bg-card shadow-card">
      <div className="flex items-center gap-1.5 border-b border-border px-4 py-3.5">
        <TrendingUp className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-semibold">Top recurring complaints</h3>
      </div>
      {!items.length ? (
        <p className="px-4 py-8 text-center text-xs text-muted-foreground">No recurring complaints in this period.</p>
      ) : (
        <ul className="space-y-3 px-4 py-4">
          {items.map((item) => (
            <li key={item.name}>
              <div className="flex items-center justify-between text-xs">
                <span className="truncate pr-2 text-foreground">{item.name}</span>
                <span className="font-semibold text-muted-foreground">{item.value}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary/70"
                  style={{ width: `${Math.max(8, (item.value / max) * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PendingAnalysisBanner({ count, onRun, running, progress = 0 }) {
  if (!count) return null;
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
      <span className="inline-flex items-center gap-2">
        <AlertTriangle className="h-4 w-4" />
        {count} feedback record{count > 1 ? "s" : ""} waiting for AI analysis.
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onRun}
          disabled={running}
          className="rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60 dark:bg-amber-200 dark:text-amber-900"
        >
          {running ? `Analysing ${progress} of ${count}…` : "Run analysis"}
        </button>
        <Link
          to="/analyzer"
          className="rounded-lg border border-amber-400/50 px-3 py-1.5 text-xs font-medium"
        >
          Open analyzer
        </Link>
      </div>
    </div>
  );
}

export function TicketLink({ id, children }) {
  return (
    <Link to="/tickets/$id" params={{ id }} className="inline-flex items-center gap-1 text-primary">
      <TicketCheck className="h-3.5 w-3.5" /> {children} <ArrowRight className="h-3 w-3" />
    </Link>
  );
}