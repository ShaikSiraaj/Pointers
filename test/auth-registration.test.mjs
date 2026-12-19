import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("signup does not request email confirmation redirects", async () => {
  const auth = await readFile("src/lib/auth.js", "utf8");
  assert.match(auth, /supabase\.auth\.signUp\(\{\s*email,\s*password\s*\}\)/);
  assert.doesNotMatch(auth, /verifyEmailCode|resendEmailCode|emailRedirectTo/);
});

test("registration proceeds to dashboard on sign-in and explains the required Supabase setting", async () => {
  const registration = await readFile("src/components/auth/RegisterPage.jsx", "utf8");
  assert.match(registration, /if \(session\)/);
  assert.match(registration, /window\.location\.href = returnTo === "\/" \? "\/dashboard" : returnTo/);
  assert.match(registration, /turn off Authentication > Providers > Email > Confirm email/i);
  assert.doesNotMatch(registration, /InputOTP|verifyEmailCode|resendEmailCode/);
});
