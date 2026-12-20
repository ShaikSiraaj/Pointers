import { useEffect, useState } from "react";
import { Outlet, useNavigate } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import Sidebar from "@/components/app/Sidebar";
import Topbar from "@/components/app/Topbar";
import OnboardingTour from "@/components/app/OnboardingTour";
import { useWorkspace } from "@/lib/WorkspaceContext";
import Logo from "@/components/Logo";
import { Loader2 } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";

export default function AppShell() {
  const { isLoading, error, needsOnboarding } = useWorkspace();
  const { t } = useLanguage();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!isLoading && needsOnboarding) navigate({ to: "/onboarding", replace: true });
  }, [isLoading, needsOnboarding, navigate]);

  useEffect(() => {
    const stored = window.localStorage.getItem("f360:sidebar");
    if (stored === "collapsed") setCollapsed(true);
  }, []);

  const toggleCollapse = () => {
    setCollapsed((value) => {
      window.localStorage.setItem("f360:sidebar", value ? "expanded" : "collapsed");
      return !value;
    });
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm">{t("Loading your workspace…")}</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-6">
        <div className="max-w-md rounded-xl border border-border bg-card p-8 text-center">
          <Logo className="mx-auto h-10 w-10" />
          <h1 className="mt-4 text-lg font-semibold">{t("We could not load your workspace")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{error.message || t("Please try again.")}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            {t("Try again")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/40 dark:bg-background">
      <div className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:block">
        <Sidebar collapsed={collapsed} onToggleCollapse={toggleCollapse} />
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <div className="relative h-full w-72">
            <Sidebar collapsed={false} onNavigate={() => setMobileOpen(false)} />
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute -right-11 top-4 rounded-lg bg-white/10 p-2 text-white"
              aria-label={t("Close navigation")}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className={collapsed ? "lg:pl-[76px]" : "lg:pl-64"}>
        <Topbar onOpenMenu={() => setMobileOpen(true)} />
        <main className="mx-auto max-w-[1500px] px-4 pb-16 pt-6 sm:px-6 lg:px-8">
          <div className="animate-fade-in">
            <Outlet />
          </div>
        </main>
      </div>
      <OnboardingTour />
    </div>
  );
}

export function MobileMenuButton({ onClick }) {
  const { t } = useLanguage();
  return (
    <button type="button" onClick={onClick} className="rounded-lg p-2 hover:bg-muted lg:hidden" aria-label={t("Open navigation")}>
      <Menu className="h-5 w-5" />
    </button>
  );
}