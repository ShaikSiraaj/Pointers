import { Buffer } from "node:buffer";
import process from "node:process";
import test from "node:test";
import assert from "node:assert/strict";
import {
  decryptOrganizationPassword,
  encryptOrganizationPassword,
  generateTemporaryPassword,
  provisionMemberLogin,
} from "../src/lib/member-password.server.js";

test("temporary member passwords are long, URL-safe, and independently generated", () => {
  const first = generateTemporaryPassword();
  const second = generateTemporaryPassword();

  assert.equal(first.length, 32);
  assert.match(first, /^[A-Za-z0-9_-]+$/);
  assert.notEqual(first, second);
});

test("organization passwords are encrypted at rest and decrypt only with the configured key", () => {
  const previousKey = process.env.MEMBER_PASSWORD_ENCRYPTION_KEY;
  process.env.MEMBER_PASSWORD_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
  try {
    const password = "Organization-Default-2026!";
    const encrypted = encryptOrganizationPassword(password);
    assert.notEqual(encrypted, password);
    assert.equal(decryptOrganizationPassword(encrypted), password);

    process.env.MEMBER_PASSWORD_ENCRYPTION_KEY = Buffer.alloc(32, 8).toString("base64");
    assert.throws(() => decryptOrganizationPassword(encrypted));
  } finally {
    if (previousKey === undefined) delete process.env.MEMBER_PASSWORD_ENCRYPTION_KEY;
    else process.env.MEMBER_PASSWORD_ENCRYPTION_KEY = previousKey;
  }
});

test("new members get a confirmed auth account and an active membership", async () => {
  let authInput;
  let membershipInput;
  const result = await provisionMemberLogin({
    authAdmin: {
      createUser: async (input) => {
        authInput = input;
        return { data: { user: { id: "new-user" } }, error: null };
      },
    },
    email: "new.member@example.com",
    fullName: "New Member",
    createMembership: async (input) => {
      membershipInput = input;
      return { id: "membership-1" };
    },
  });

  assert.equal(authInput.email, "new.member@example.com");
  assert.equal(authInput.email_confirm, true);
  assert.equal(authInput.user_metadata.full_name, "New Member");
  assert.equal(authInput.password, result.temporaryPassword);
  assert.equal(membershipInput.userId, "new-user");
  assert.equal(membershipInput.status, "active");
  assert.deepEqual(result.record, { id: "membership-1" });
});

test("new members receive the organization's configured default password", async () => {
  let authInput;
  const result = await provisionMemberLogin({
    authAdmin: {
      createUser: async (input) => {
        authInput = input;
        return { data: { user: { id: "new-user" } }, error: null };
      },
    },
    email: "new.member@example.com",
    fullName: "New Member",
    defaultPassword: "Organization-Default-2026!",
    createMembership: async () => ({ id: "membership-1" }),
  });

  assert.equal(authInput.password, "Organization-Default-2026!");
  assert.equal(result.temporaryPassword, "Organization-Default-2026!");
  assert.equal(result.usedOrganizationDefault, true);
});

test("existing accounts keep their password when added to another organization", async () => {
  let createdAuthUser = false;
  let membershipInput;
  const result = await provisionMemberLogin({
    authAdmin: {
      createUser: async () => {
        createdAuthUser = true;
        return { data: { user: { id: "unexpected" } }, error: null };
      },
    },
    email: "existing.member@example.com",
    fullName: "Existing Member",
    existingUser: { id: "existing-user" },
    createMembership: async (input) => {
      membershipInput = input;
      return { id: "membership-2" };
    },
  });

  assert.equal(createdAuthUser, false);
  assert.deepEqual(membershipInput, { userId: "existing-user", status: "active" });
  assert.equal(result.temporaryPassword, undefined);
});

test("new auth account is deleted if membership creation fails", async () => {
  let deletedUserId;
  await assert.rejects(
    provisionMemberLogin({
      authAdmin: {
        createUser: async () => ({ data: { user: { id: "orphan-user" } }, error: null }),
        deleteUser: async (id) => {
          deletedUserId = id;
          return { error: null };
        },
      },
      email: "new.member@example.com",
      fullName: "New Member",
      createMembership: async () => {
        throw new Error("membership insert failed");
      },
    }),
    /membership insert failed/
  );
  assert.equal(deletedUserId, "orphan-user");
});
