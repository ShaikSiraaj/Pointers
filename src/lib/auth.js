import { supabase } from "@/lib/supabase";

const origin = () => window.location.origin;

// ---- Sign in / up ---------------------------------------------------------------------------
// Returns { mfaRequired } - true when the account has an authenticator app and a code is still needed.
export async function signInWithPassword(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return { mfaRequired: await needsMfa() };
}

export async function needsMfa() {
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.nextLevel === "aal2" && data?.currentLevel !== "aal2";
}

export async function verifyTotp(code) {
  const { data: factors, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  const factor = factors.totp?.[0];
  if (!factor) throw new Error("No authenticator app is set up for this account.");
  const { data: challenge, error: cErr } = await supabase.auth.mfa.challenge({ factorId: factor.id });
  if (cErr) throw cErr;
  const { error: vErr } = await supabase.auth.mfa.verify({ factorId: factor.id, challengeId: challenge.id, code });
  if (vErr) throw vErr;
}

// Returns a session only when Supabase email confirmation is disabled.
export async function signUp(email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  return { session: data.session };
}

export async function signInWithGoogle(returnTo = "/") {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: new URL(returnTo, origin()).href },
  });
  if (error) throw error;
}

export async function requestPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin()}/reset-password` });
  if (error) throw error;
}

export async function updatePassword(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

export const signOut = () => supabase.auth.signOut();

// ---- Authenticator-app (TOTP) management ---------------------------------------------------
export async function listTotpFactors() {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  return data.totp || [];
}
export async function enrollTotp() {
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp" });
  if (error) throw error;
  return data; // { id, totp: { qr_code, secret, uri } }
}
export async function confirmTotp(factorId, code) {
  const { data: challenge, error } = await supabase.auth.mfa.challenge({ factorId });
  if (error) throw error;
  const { error: vErr } = await supabase.auth.mfa.verify({ factorId, challengeId: challenge.id, code });
  if (vErr) throw vErr;
}
export async function removeTotp(factorId) {
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) throw error;
}

// ---- File upload (private bucket "uploads") -------------------------------------------------
export async function uploadPrivateFile(file) {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Please sign in to upload files.");
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${userId}/${Date.now()}-${safe}`;
  const { error } = await supabase.storage.from("uploads").upload(path, file, { contentType: file.type || undefined });
  if (error) throw error;
  return { file_uri: path };
}
