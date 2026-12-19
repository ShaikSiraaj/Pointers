import { Link, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard,
  MessageSquarePlus,
  MessagesSquare,
  Brain,
  ListChecks,
  Radar,
  TicketCheck,
  Building2,
  MapPin,
  LineChart,
  FileBarChart,
  Sparkles,
  BookOpen,
  Bell,
  Users,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import Logo from "@/components/Logo";
import { usePermissions, useWorkspace } from "@/lib/WorkspaceContext";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/LanguageContext";

const groups = [
  {
    label: "Workspace",
    items: [
      { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
      { to: "/submit", label: "Submit Feedback", icon: MessageSquarePlus },
      { to: "/feedback", label: "All Feedback", icon: MessagesSquare },
      { to: "/analyzer", label: "AI Analyzer", icon: Brain, staff: true },
    ],
  },
  {
    label: "Resolution",
    items: [
      { to: "/issues", label: "Issue Management", icon: ListChecks, staff: true },
      { to: "/emerging", label: "Emerging Issues", icon: Radar, staff: true },
      { to: "/tickets", label: "Action Tickets", icon: TicketCheck, staff: true },
    ],
  },
  {
    label: "Organization",
    items: [
      { to: "/departments", label: "Departments", icon: Building2 },
      { to: "/locations", label: "Stores / Campuses", icon: MapPin },
      { to: "/users", label: "User Management", icon: Users, manager: true },
    ],
  },
  {
    label: "Intelligence",
    items: [
      { to: "/analytics", label: "Sentiment Analytics", icon: LineChart },
      { to: "/reports", label: "Reports", icon: FileBarChart, reports: true },
      { to: "/assistant", label: "AI Assistant", icon: Sparkles, staff: true },
      { to: "/knowledge", label: "Knowledge Base", icon: BookOpen },
    ],
  },
  {
    label: "System",
    items: [
      { to: "/notifications", label: "Notifications", icon: Bell },
      { to: "/settings", label: "Settings", icon: Settings, admin: true },
    ],
  },
];

export default function Sidebar({ collapsed = false, onToggleCollapse, onNavigate }) {
  const { t } = useLanguage();
  const { isStaff, isManager, isAdmin, canViewReports } = usePermissions();
  const { org, unreadCount } = useWorkspace();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  const visible = (item) => {
    if (item.admin && !isAdmin) return false;
    if (item.manager && !isManager) return false;
    if (item.reports && !canViewReports) return false;
    if (item.staff && !isStaff) return false;
    return true;
  };

  return (
    <aside
      className={cn(
        "relative flex h-full flex-col overflow-hidden bg-sidebar text-sidebar-foreground transition-all duration-300",
        collapsed ? "w-[76px]" : "w-64"
      )}
    >
      <div className="sidebar-glow-top pointer-events-none absolute inset-0" />
      <div className="sidebar-glow-bottom pointer-events-none absolute inset-x-0 bottom-0 h-40" />

      <div
        className={cn(
          "relative flex h-16 shrink-0 items-center border-b border-white/10",
          collapsed ? "justify-center px-2" : "px-5"
        )}
      >
        <Link to="/dashboard" className="flex items-center" onClick={onNavigate}>
          {collapsed ? (
            <Logo className="h-9 w-9" />
          ) : (
            <Logo withWordmark wordmarkClassName="text-white" />
          )}
        </Link>
      </div>

      {!collapsed && org && (
        <div className="relative mx-3 mt-4 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
          <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-white/45">
            <span className="h-1.5 w-1.5 rounded-full bg-sidebar-primary" />
            {t(org.domain === "retail" ? "Retail workspace" : "Education workspace")}
          </p>
          <p className="mt-1.5 truncate text-sm font-semibold text-white">{org.name}</p>
          <p className="mt-0.5 text-[11px] text-white/45">
            {org.locations?.length || 0} {t(org.domain === "retail" ? "stores" : "campuses")} ·{" "}
            {org.departments?.length || 0} {t("departments")}
          </p>
        </div>
      )}

      <nav className="scrollbar-thin relative mt-4 flex-1 space-y-5 overflow-y-auto px-3 pb-6">
        {groups.map((group) => {
          const items = group.items.filter(visible);
          if (!items.length) return null;
          return (
            <div key={group.label}>
              {!collapsed && (
                <p className="mb-1.5 px-2.5 text-[9px] font-semibold uppercase tracking-[0.18em] text-white/35">
                  {t(group.label)}
                </p>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const active = pathname === item.to || pathname.startsWith(`${item.to}/`);
                  const isNotifications = item.to === "/notifications";
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={onNavigate}
                      title={collapsed ? t(item.label) : undefined}
                      className={cn(
                        "group relative flex items-center gap-2.5 rounded-lg py-2 text-[13px] transition-all duration-150",
                        collapsed ? "justify-center px-2" : "px-2.5",
                        active
                          ? "bg-white/[0.09] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]"
                          : "text-white/60 hover:bg-white/[0.05] hover:text-white"
                      )}
                    >
                      {active && (
                        <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-sidebar-primary shadow-[0_0_12px_hsl(var(--sidebar-primary)/0.8)]" />
                      )}
                      <item.icon
                        className={cn(
                          "h-[17px] w-[17px] shrink-0 transition-colors",
                          active ? "text-sidebar-primary" : "text-white/50 group-hover:text-white/80"
                        )}
                        strokeWidth={active ? 2.2 : 1.9}
                      />
                      {!collapsed && <span className="truncate">{t(item.label)}</span>}
                      {!collapsed && isNotifications && unreadCount > 0 && (
                        <span className="ml-auto rounded-full bg-sidebar-primary/20 px-1.5 py-0.5 text-[10px] font-semibold text-sidebar-primary">
                          {unreadCount}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {onToggleCollapse && (
        <div className="relative border-t border-white/10 p-3">
          <button
            type="button"
            onClick={onToggleCollapse}
            className={cn(
              "flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[11px] text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white",
              collapsed && "justify-center"
            )}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            {!collapsed && t("Collapse sidebar")}
          </button>
        </div>
      )}
    </aside>
  );
}