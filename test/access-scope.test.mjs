import test from "node:test";
import assert from "node:assert/strict";
import {
  canAccessLocation,
  isOrganizationWideManager,
  requireOrganizationWideManager,
} from "../src/lib/access-scope.js";
import { canAccessTicket } from "../src/lib/ticket-access.server.js";

test("location-scoped managers can access only their assigned locations", () => {
  const membership = { role: "manager", location_ids: ["branch-1", "branch-2"] };

  assert.equal(canAccessLocation(membership, "branch-1"), true);
  assert.equal(canAccessLocation(membership, "branch-3"), false);
  assert.equal(canAccessTicket(membership, { location_id: "branch-1" }), true);
  assert.equal(canAccessTicket(membership, { location_id: "branch-3" }), false);
  assert.equal(isOrganizationWideManager(membership), false);
  assert.throws(() => requireOrganizationWideManager(membership), /organization-wide manager access/);
});

test("unscoped managers and organization admins retain organization-wide access", () => {
  const manager = { role: "manager", location_ids: [] };
  const admin = { role: "org_admin", location_ids: ["branch-1"] };

  assert.equal(canAccessLocation(manager, "branch-3"), true);
  assert.equal(canAccessLocation(admin, "branch-3"), true);
  assert.equal(isOrganizationWideManager(manager), true);
  assert.equal(isOrganizationWideManager(admin), true);
  assert.doesNotThrow(() => requireOrganizationWideManager(manager));
});
