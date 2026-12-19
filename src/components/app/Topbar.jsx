import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import {
  Bell,
  Building2,
  Check,
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { ROLE_LABELS, useWorkspace } from "@/lib/WorkspaceContext";
import { listNotifications } from "@/lib/fns/workspace";
import { markNotificationsRead } from "@/lib/fns/feedback";
import { switchOrganization } from "@/lib/fns/admin";
import { initials, relativeTime } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/LanguageContext";
import LanguageSelector from "@/components/app/LanguageSelector";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function Topbar({ onOpenMenu }) {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { org, profile, role, data, refresh } = useWorkspace();
  const { theme, setTheme } = useTheme();
  const { t } = useLanguage();
  const [search, setSearch] = useState("");
  const [switching, setSwitching] = useState(false);

  const notifications = useQuery({
    queryKey: ["notifications", org?.id],
    queryFn: () => listNotifications(),
    enabled: Boolean(org?.id),
    staleTime: 15000,
  });

  const unread = (notifications.data || []).filter((n) => !n.read);
  const organizations = data?.organizations || [];

  const onSearch = (event) => {
    event.preventDefault();
    if (!search.trim()) return;
    navigate({ to: "/feedback", search: { q: search.trim() } });
  };

  const handleSwitch = async (organizationId) => {
    if (organizationId === org?.id) return;
    setSwitching(true);
    try {
      await switchOrganization({ data: { organizationId } });
      await refresh();
      window.location.assign("/dashboard");
    } finally {
      setSwitching(false);
    }
  };

  const markAll = async () => {
    await markNotificationsRead({ data: {} });
    notifications.refetch();
    refresh();
  };

  const openLink = (link) => {
    const target = link || "/notifications";
    const match = target.match(/^\/(feedback|tickets)\/([^/]+)$/);
    if (match) {
      navigate({ to: `/${match[1]}/$id`, params: { id: match[2] } });
      return;
    }
    navigate({ to: target });
  };

  return (
    <header className="sticky top-0 z-30 border-b border-border/70 bg-background/80 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onOpenMenu}
          className="rounded-lg p-2 text-muted-foreground hover:bg-muted lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>

        <form onSubmit={onSearch} className="relative hidden max-w-md flex-1 sm:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("Search feedback, references, tickets…")}
            className="h-10 w-full rounded-xl border border-border/70 bg-muted/50 pl-9 pr-3 text-sm text-foreground shadow-sm outline-none transition-all placeholder:text-muted-foreground focus:border-primary/40 focus:bg-background focus:ring-2 focus:ring-primary/15"
          />
        </form>

        <div className="ml-auto flex items-center gap-1.5">
          <LanguageSelector />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-2 rounded-xl border border-border/70 bg-card px-2.5 py-1.5 text-xs font-medium shadow-sm transition-colors hover:border-primary/30 hover:bg-muted/60"
                disabled={switching}
              >
                <Building2 className="h-3.5 w-3.5 text-primary" />
                <span className="hidden max-w-[9rem] truncate sm:inline">{org?.name || t("Organization")}</span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
                {t("Switch organization")}
              </DropdownMenuLabel>
              {organizations.map((organization) => (
                <DropdownMenuItem
                  key={organization.id}
                  onClick={() => handleSwitch(organization.id)}
                  className="flex items-start gap-2"
                >
                  <Check
                    className={cn(
                      "mt-0.5 h-4 w-4 shrink-0",
                      organization.id === org?.id ? "text-primary" : "text-transparent"
                    )}
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{organization.name}</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {ROLE_LABELS[organization.role] || organization.role}
                      {organization.is_demo ? " · demo" : ""}
                    </span>
                  </span>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate({ to: "/onboarding" })}>
                <Building2 className="mr-2 h-4 w-4" /> {t("Create another organization")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <button
            type="button"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted"
            aria-label={t("Toggle theme")}
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="relative rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unread.length > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-semibold text-white">
                    {unread.length}
                  </span>
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80">
              <div className="flex items-center justify-between px-2 py-1.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t("Notifications")}
                </span>
                {unread.length > 0 && (
                  <button type="button" onClick={markAll} className="text-[11px] font-medium text-primary">
                    {t("Mark all read")}
                  </button>
                )}
              </div>
              <DropdownMenuSeparator />
              <div className="max-h-80 overflow-y-auto">
                {(notifications.data || []).slice(0, 8).map((item) => (
                  <DropdownMenuItem
                    key={item.id}
                    onClick={() => openLink(item.link)}
                    className="flex flex-col items-start gap-0.5 py-2"
                  >
                    <span className="flex w-full items-start gap-2">
                      <span
                        className={cn(
                          "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                          item.severity === "critical"
                            ? "bg-red-500"
                            : item.severity === "warning"
                            ? "bg-amber-500"
                            : item.severity === "success"
                            ? "bg-emerald-500"
                            : "bg-primary"
                        )}
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-medium text-foreground">{item.title}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">{item.message}</span>
                        <span className="block text-[10px] text-muted-foreground/70">
                          {relativeTime(item.created_date)}
                        </span>
                      </span>
                    </span>
                  </DropdownMenuItem>
                ))}
                {!notifications.data?.length && (
                  <p className="px-3 py-6 text-center text-xs text-muted-foreground">{t("No notifications yet.")}</p>
                )}
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate({ to: "/notifications" })}>
                {t("View all notifications")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="ml-1 flex items-center gap-2 rounded-lg p-1 hover:bg-muted">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-primary/20 to-accent/20 text-xs font-semibold text-primary ring-1 ring-primary/20">
                  {initials(profile?.full_name || profile?.email)}
                </span>
                <span className="hidden text-left sm:block">
                  <span className="block max-w-[10rem] truncate text-xs font-medium">
                    {profile?.full_name}
                  </span>
                  <span className="block text-[10px] text-muted-foreground">{ROLE_LABELS[role] || role}</span>
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <span className="block text-sm font-medium">{profile?.full_name}</span>
                <span className="block truncate text-xs font-normal text-muted-foreground">{profile?.email}</span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate({ to: "/settings" })}>
                <UserRound className="mr-2 h-4 w-4" /> {t("Profile & settings")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate({ to: "/notifications" })}>
                <Bell className="mr-2 h-4 w-4" /> {t("Notifications")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate({ to: "/settings" })}>
                <Settings className="mr-2 h-4 w-4" /> {t("Organization settings")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => logout()}>
                <LogOut className="mr-2 h-4 w-4" /> {t("Sign out")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}