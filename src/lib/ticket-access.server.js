import { canAccessLocation } from "./access-scope.js";

const PRIVILEGED_ROLES = new Set(["org_admin", "manager", "super_admin"]);

export function canAccessTicket(membership, ticket, assignments = []) {
  if (!membership || !ticket) return false;
  if (PRIVILEGED_ROLES.has(membership.role)) {
    return membership.role !== "manager" || canAccessLocation(membership, ticket.location_id);
  }
  if (membership.role !== "department_owner") return false;
  if (!(membership.department_ids || []).includes(ticket.department_id)) return false;

  const scopedAssignments = assignments.filter(
    (assignment) =>
      assignment.active !== false &&
      assignment.location_id === ticket.location_id &&
      assignment.department_id === ticket.department_id
  );
  if (scopedAssignments.length) {
    return scopedAssignments.some(
      (assignment) =>
        assignment.primary_membership_id === membership.id ||
        assignment.backup_membership_id === membership.id
    );
  }

  if (assignments.some((assignment) =>
    assignment.active !== false && assignment.department_id === ticket.department_id
  )) {
    return false;
  }

  const locationIds = membership.location_ids || [];
  return !locationIds.length || locationIds.includes(ticket.location_id);
}

export function filterTicketsByAccess(tickets, membership, assignments = []) {
  return tickets.filter((ticket) => canAccessTicket(membership, ticket, assignments));
}
