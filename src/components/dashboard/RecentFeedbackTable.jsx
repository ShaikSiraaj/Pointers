import { Link } from "@tanstack/react-router";
import { ArrowRight, Inbox } from "lucide-react";
import StatusBadge from "@/components/app/StatusBadge";
import { relativeTime } from "@/lib/ui";

export default function RecentFeedbackTable({ items }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-card">
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <div>
          <h3 className="text-sm font-semibold">Recent feedback</h3>
          <p className="text-[11px] text-muted-foreground">Latest submissions in this period</p>
        </div>
        <Link to="/feedback" className="inline-flex items-center gap-1 text-xs font-medium text-primary">
          View all <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {!items.length ? (
        <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <Inbox className="mb-2 h-6 w-6 text-muted-foreground" />
          <p className="text-sm font-medium">No feedback yet</p>
          <p className="mt-1 text-xs text-muted-foreground">Submit feedback to see it analysed here.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Feedback</th>
                <th className="px-3 py-2.5 font-medium">Category</th>
                <th className="px-3 py-2.5 font-medium">Location</th>
                <th className="px-3 py-2.5 font-medium">Sentiment</th>
                <th className="px-3 py-2.5 font-medium">Severity</th>
                <th className="px-5 py-2.5 text-right font-medium">When</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-border/70 last:border-0 hover:bg-muted/40">
                  <td className="max-w-[300px] px-5 py-3">
                    <Link to="/feedback/$id" params={{ id: item.id }} className="block">
                      <span className="line-clamp-1 text-sm text-foreground">{item.text}</span>
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">
                        {item.reference} · {item.status === "analyzed" ? `${item.issue_count || 0} issues` : item.status}
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 py-3 text-xs text-muted-foreground">{item.category || "—"}</td>
                  <td className="px-3 py-3 text-xs text-muted-foreground">{item.location}</td>
                  <td className="px-3 py-3">
                    <StatusBadge kind="sentiment" value={item.sentiment} />
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge kind="severity" value={item.severity} />
                  </td>
                  <td className="px-5 py-3 text-right text-[11px] text-muted-foreground">
                    {relativeTime(item.submitted_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}