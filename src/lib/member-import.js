export const MEMBER_ROLES = ["org_admin", "manager", "department_owner", "submitter"];

const ROLE_ALIASES = {
  department_head: "department_owner",
  regional_manager: "manager",
  store_manager: "manager",
  organization_admin: "org_admin",
  feedback_submitter: "submitter",
};

export function normalizeMemberRole(value) {
  const roleValue = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  return {
    roleValue,
    role: ROLE_ALIASES[roleValue] || roleValue || "department_owner",
  };
}
