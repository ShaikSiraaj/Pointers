import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function encryptionKey() {
  const encoded = process.env.MEMBER_PASSWORD_ENCRYPTION_KEY || "";
  const key = Buffer.from(encoded, "base64");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || key.length !== 32) {
    throw Object.assign(
      new Error("Set MEMBER_PASSWORD_ENCRYPTION_KEY to a base64-encoded 32-byte key before saving or using the organization default password."),
      { status: 500 }
    );
  }
  return key;
}

export function generateTemporaryPassword() {
  return randomBytes(24).toString("base64url");
}

export function encryptOrganizationPassword(password) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

export function decryptOrganizationPassword(encrypted) {
  const [version, ivText, tagText, ciphertextText, extra] = String(encrypted || "").split(".");
  if (version !== "v1" || !ivText || !tagText || !ciphertextText || extra !== undefined) {
    throw new Error("The organization default password is encrypted in an unsupported format.");
  }
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivText, "base64url"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextText, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export async function provisionMemberLogin({
  authAdmin,
  email,
  fullName,
  existingUser,
  defaultPassword,
  createMembership,
}) {
  if (existingUser) {
    const record = await createMembership({ userId: existingUser.id, status: "active" });
    return { record };
  }

  const temporaryPassword = defaultPassword || generateTemporaryPassword();
  const { data, error } = await authAdmin.createUser({
    email,
    password: temporaryPassword,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) throw error;
  if (!data?.user) {
    throw Object.assign(new Error("The authentication provider did not return the new member account."), { status: 502 });
  }

  let record;
  try {
    record = await createMembership({ userId: data.user.id, status: "active" });
  } catch (saveError) {
    const { error: cleanupError } = await authAdmin.deleteUser(data.user.id);
    if (cleanupError) {
      throw Object.assign(
        new Error(`Could not save the member, and cleanup of the newly created account failed: ${cleanupError.message}`),
        { status: 500, cause: saveError }
      );
    }
    throw saveError;
  }
  return { record, temporaryPassword, usedOrganizationDefault: Boolean(defaultPassword) };
}
