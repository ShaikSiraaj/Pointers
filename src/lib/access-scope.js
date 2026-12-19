export function managerLocationIds(membership) {
  return Array.isArray(membership?.location_ids) ? membership.location_ids : [];
}

export function isOrganizationWideManager(membership) {
  if (!membership) return false;
  if (["org_admin", "super_admin"].includes(membership.role)) return true;
  return membership.role === "manager" && managerLocationIds(membership).length === 0;
}

export function canAccessLocation(membership, locationId) {
  if (!membership) return false;
  if (["org_admin", "super_admin"].includes(membership.role)) return true;
  if (membership.role === "manager") {
    const locationIds = managerLocationIds(membership);
    return locationIds.length === 0 || Boolean(locationId && locationIds.includes(locationId));
  }
  return Boolean(locationId && managerLocationIds(membership).includes(locationId));
}

export function requireOrganizationWideManager(membership) {
  if (!isOrganizationWideManager(membership)) {
    throw Object.assign(new Error("This action requires organization-wide manager access."), { status: 403 });
  }
}
