import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { ArrowRight, Loader2, Search } from "lucide-react";
import Logo from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import StatusBadge from "@/components/app/StatusBadge";
import { trackFeedback } from "@/lib/fns/public";
import { formatDate } from "@/lib/ui";

export const Route = createFileRoute("/track")({
  validateSearch: (search) => ({ ref: typeof search.ref === "string" ? search.ref : undefined }),
  head: () => ({ meta: [{ title: "Track your feedback · POINTERS" }] }),
  component: TrackPage,
});

function TrackPage() {
  const { ref } = Route.useSearch();
  const [reference, setReference] = useState(ref || "");

  const lookup = useMutation({
    mutationFn: (value) => trackFeedback({ data: { reference: value } }),
  });

  const result = lookup.data;

  return (
    <div className="min-h-screen bg-muted/30 py-12">
      <div className="mx-auto max-w-xl px-5">
        <div className="flex items-center justify-between">
          <Logo withWordmark />
          <Link to="/" className="text-xs font-medium text-muted-foreground hover:text-foreground">
            Home
          </Link>
        </div>

        <div className="mt-6 rounded-2xl border border-border bg-card p-6 sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight">Track your feedback</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Enter the reference you received after submitting. The reference is the only key — no account needed.
          </p>

          <form
            className="mt-5 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (reference.trim().length < 4) return;
              lookup.mutate(reference.trim().toUpperCase());
            }}
          >
            <Input
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder="FB-XXXXXXXX"
              className="font-mono"
            />
            <Button type="submit" disabled={lookup.isPending}>
              {lookup.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            </Button>
          </form>

          {lookup.isError && (
            <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">
              {lookup.error.message || "Lookup failed. Please try again."}
            </p>
          )}

          {result && !result.found && (
            <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              No feedback found for that reference. Check the code and try again.
            </p>
          )}

          {result?.found && (
            <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-border p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">{result.reference}</span>
                  <StatusBadge kind="ticket" value={result.status} />
                  <StatusBadge kind="severity" value={result.severity} />
                  <StatusBadge kind="sentiment" value={result.sentiment} />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Submitted {formatDate(result.submitted_at, true)}</p>
                {result.summary && <p className="mt-2 text-sm text-foreground">{result.summary}</p>}
              </div>

              {result.issues?.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Issues identified</p>
                  <ul className="mt-2 space-y-1.5">
                    {result.issues.map((issue, index) => (
                      <li key={index} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs">
                        <span>{issue.category}</span>
                        <span className="flex items-center gap-1.5">
                          <StatusBadge kind="severity" value={issue.severity} />
                          <StatusBadge kind="ticket" value={issue.status} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {result.tickets?.length > 0 ? (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Resolution progress</p>
                  <ul className="mt-2 space-y-1.5">
                    {result.tickets.map((ticket) => (
                      <li key={ticket.ticket_number} className="rounded-lg border border-border px-3 py-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[11px] text-muted-foreground">{ticket.ticket_number}</span>
                          <StatusBadge kind="ticket" value={ticket.status} />
                        </div>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {ticket.resolution_date
                            ? `Resolved ${formatDate(ticket.resolution_date)} · verification ${ticket.verification_status}`
                            : `Due ${formatDate(ticket.due_date)}`}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No action ticket has been raised yet. The team reviews and routes feedback before work starts.
                </p>
              )}
            </div>
          )}

          <div className="mt-6 border-t border-border pt-4">
            <Link to="/" className="inline-flex items-center gap-1 text-xs font-medium text-primary">
              Learn about POINTERS <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}