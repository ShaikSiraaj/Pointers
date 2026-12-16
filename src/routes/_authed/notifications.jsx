import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Bell, BellOff, CheckCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/app/EmptyState";
import { Button } from "@/components/ui/button";
import { listNotifications } from "@/lib/fns/workspace";
import { markNotificationsRead } from "@/lib/fns/feedback";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { relativeTime } from "@/lib/ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/notifications")({
  head: () => ({ meta: [{ title: "Notifications · POINTERS" }] }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const { org, refresh } = useWorkspace();
  const navigate = useNavigate();
  const [filter, setFilter] = useState("all");

  const notifications = useQuery({
    queryKey: ["notifications-page", org?.id],
    queryFn: () => listNotifications(),
    enabled: Boolean(org?.id),
  });

  const markAll = useMutation({
    mutationFn: () => markNotificationsRead({ data: {} }),
    onSuccess: () => {
      notifications.refetch();
      refresh();
      toast.success("All notifications marked as read");
    },
  });

  const items = (notifications.data || []).filter((item) => {
    if (filter === "unread") return !item.read;
    if (filter === "critical") return item.severity === "critical" || item.severity === "warning";
    return true;
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        description="Critical feedback, emerging issues, assignments, deadlines and resolutions in one place."
        actions={
          <Button size="sm" variant="outline" onClick={() => markAll.mutate()} disabled={markAll.isPending}>
            <CheckCheck className="mr-1.5 h-4 w-4" /> Mark all read
          </Button>
        }
      />

      <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
        {[
          { key: "all", label: "All" },
          { key: "unread", label: "Unread" },
          { key: "critical", label: "Critical & warnings" },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium",
              filter === tab.key ? "bg-primary text-primary-foreground" : "text-muted-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {notifications.isLoading ? (
          <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading notifications…
          </div>
        ) : !items.length ? (
          <EmptyState icon={BellOff} title="Nothing here" description="You are all caught up." />
        ) : (
          <ul className="divide-y divide-border">
            {items.map((item) => (
              <li
                key={item.id}
                className={cn("flex cursor-pointer items-start gap-3 px-5 py-3.5 hover:bg-muted/40", !item.read && "bg-primary/[0.03]")}
                onClick={() => {
                  markNotificationsRead({ data: { ids: [item.id] } }).then(() => {
                    notifications.refetch();
                    refresh();
                  });
                  if (item.link) {
                    const match = item.link.match(/^\/(feedback|tickets)\/([^/]+)$/);
                    if (match) navigate({ to: `/${match[1]}/$id`, params: { id: match[2] } });
                    else navigate({ to: item.link });
                  }
                }}
              >
                <span
                  className={cn(
                    "mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                    item.severity === "critical"
                      ? "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400"
                      : item.severity === "warning"
                      ? "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400"
                      : item.severity === "success"
                      ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
                      : "bg-primary/10 text-primary"
                  )}
                >
                  <Bell className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{item.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{item.message}</p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground/70">{relativeTime(item.created_date)}</p>
                </div>
                {!item.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}