import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getAnalysisStatus, getWorkspace } from "@/lib/fns/workspace";
import { analyzePending } from "@/lib/fns/feedback";
import { runAnalysisQueue } from "@/lib/analysis-queue";
import { isOrganizationWideManager } from "@/lib/access-scope";

const WorkspaceContext = createContext(null);

export function WorkspaceProvider({ children }) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["workspace"],
    queryFn: () => getWorkspace(),
    staleTime: 20000,
    retry: false,
  });

  const value = useMemo(
    () => ({
      data: query.data,
      isLoading: query.isPending,
      error: query.error,
      org: query.data?.org || null,
      membership: query.data?.membership || null,
      profile: query.data?.profile || null,
      role: query.data?.membership?.role || "submitter",
      organizations: query.data?.organizations || [],
      unreadCount: query.data?.unreadCount || 0,
      needsOnboarding: Boolean(query.data?.needsOnboarding),
      refresh: () => queryClient.invalidateQueries({ queryKey: ["workspace"] }),
    }),
    [query.data, query.isPending, query.error, queryClient]
  );

  const canRunAutomaticAnalysis = ["org_admin", "manager"].includes(value.role);

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
      {!value.isLoading && value.org?.id && canRunAutomaticAnalysis && (
        <AutomaticAnalysisWorker orgId={value.org.id} />
      )}
    </WorkspaceContext.Provider>
  );
}

function AutomaticAnalysisWorker({ orgId }) {
  const queryClient = useQueryClient();
  const running = useRef(false);
  const blockedUpdate = useRef("");
  const status = useQuery({
    queryKey: ["analysis-status", orgId],
    queryFn: () => getAnalysisStatus(),
    refetchInterval: 10000,
  });

  useEffect(() => {
    const pendingCount = status.data?.pendingCount || 0;
    const update = status.data?.lastFeedbackUpdate || "";
    if (!pendingCount || running.current || blockedUpdate.current === update) return;

    running.current = true;
    runAnalysisQueue((limit) => analyzePending({ data: { limit } }))
      .catch((error) => {
        blockedUpdate.current = update;
        console.error("Automatic feedback analysis stopped.", error);
        toast.error(error?.message || "Automatic analysis stopped. Check the AI Analyzer.");
      })
      .finally(async () => {
        running.current = false;
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["analysis-status", orgId] }),
          queryClient.invalidateQueries({ queryKey: ["dashboard", orgId] }),
          queryClient.invalidateQueries({ queryKey: ["analyzer", "pending", orgId] }),
          queryClient.invalidateQueries({ queryKey: ["analyzer", "failed", orgId] }),
          queryClient.invalidateQueries({ queryKey: ["analyzer", "review", orgId] }),
        ]);
      });
  }, [orgId, queryClient, status.data?.lastFeedbackUpdate, status.data?.pendingCount]);

  return null;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}

export const ROLE_LABELS = {
  org_admin: "Organization Admin",
  manager: "Manager",
  store_manager: "Store Manager",
  store_staff: "Store Staff",
  regional_manager: "Regional Manager",
  department_owner: "Department Owner",
  submitter: "Feedback Submitter",
  super_admin: "Platform Super Admin",
};

export function usePermissions() {
  const { role, membership } = useWorkspace();
  const canViewReports = isOrganizationWideManager(membership);
  return {
    role,
    membership,
    isAdmin: role === "org_admin" || role === "super_admin",
    isManager: role === "manager" || role === "org_admin" || role === "super_admin",
    isOrganizationWideManager: canViewReports,
    isStaff: ["org_admin", "manager", "department_owner", "super_admin"].includes(role),
    isDepartmentOwner: role === "department_owner",
    canManageTaxonomy: role === "org_admin",
    canManageTickets: ["org_admin", "manager", "department_owner"].includes(role),
    canViewReports,
  };
}