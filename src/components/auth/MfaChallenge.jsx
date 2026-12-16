import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthError, SubmitButton } from "@/components/auth/parts";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { verifyTotp } from "@/lib/auth";

// Second sign-in step: the 6-digit code from the user's authenticator app.
export function MfaChallenge({ returnTo }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await verifyTotp(code);
      window.location.href = returnTo;
    } catch (err) {
      setError(err.message || "Invalid code");
      setBusy(false);
    }
  }

  return (
    <AuthLayout icon={ShieldCheck} title="Two-step verification" subtitle="Enter the 6-digit code from your authenticator app">
      <form onSubmit={submit}>
        <AuthError>{error}</AuthError>
        <div className="mb-6 flex justify-center">
          <InputOTP maxLength={6} value={code} onChange={setCode} autoFocus>
            <InputOTPGroup>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <InputOTPSlot key={i} index={i} />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </div>
        <SubmitButton busy={busy} busyLabel="Verifying..." disabled={busy || code.length < 6}>
          Verify
        </SubmitButton>
      </form>
    </AuthLayout>
  );
}
