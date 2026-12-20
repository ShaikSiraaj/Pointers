import { createContext, useContext, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getWorkspace } from "@/lib/fns/workspace";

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

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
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
  return {
    role,
    membership,
    isAdmin: role === "org_admin" || role === "super_admin",
    isManager: ["manager", "store_manager", "regional_manager", "org_admin", "super_admin"].includes(role),
    isStaff: ["org_admin", "manager", "store_manager", "store_staff", "regional_manager", "department_owner", "super_admin"].includes(role),
    isDepartmentOwner: role === "department_owner",
    canManageTaxonomy: role === "org_admin",
    canManageTickets: ["org_admin", "manager", "department_owner"].includes(role),
    canViewReports: ["org_admin", "manager"].includes(role),
  };
}