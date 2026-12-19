import test from "node:test";
import assert from "node:assert/strict";
import { MEMBER_ROLES, normalizeMemberRole } from "../src/lib/member-import.js";

test("employee import recognizes the supplied POINTERS role column values", () => {
  assert.deepEqual(
    ["department_owner", "manager", "org_admin"].map((role) => normalizeMemberRole(role).role),
    ["department_owner", "manager", "org_admin"]
  );
  assert.deepEqual(MEMBER_ROLES, ["org_admin", "manager", "department_owner", "submitter"]);
});

test("employee display role labels normalize to existing application roles", () => {
  assert.equal(normalizeMemberRole("Department Head").role, "department_owner");
  assert.equal(normalizeMemberRole("Regional Manager").role, "manager");
  assert.equal(normalizeMemberRole("Store Manager").role, "manager");
  assert.equal(normalizeMemberRole("Organization Admin").role, "org_admin");
});
