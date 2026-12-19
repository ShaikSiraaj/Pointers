import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import Logo from "@/components/Logo";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/auth/callback")({
  ssr: false,
  component: AuthCallbackPage,
});

function AuthCallbackPage() {
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function completeConfirmation() {
      const params = new URLSearchParams(window.location.search);
      const callbackError =
        params.get("error_description") ||
        params.get("error") ||
        new URLSearchParams(window.location.hash.slice(1)).get("error_description");

      if (callbackError) {
        if (!cancelled) setError(callbackError.replace(/\+/g, " "));
        return;
      }

      const code = params.get("code");
      if (code) {
        let session = (await supabase.auth.getSession()).data.session;
        if (!session) {
          const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          session = data.session;
          if (exchangeError) {
            if (!cancelled) setError(exchangeError.message || "The confirmation link could not be completed.");
            return;
          }
        }
        if (!session) {
          if (!cancelled) setError("The confirmation link is missing or has expired.");
          return;
        }
      } else {
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) {
          if (!cancelled) setError(sessionError.message || "The confirmation link could not be completed.");
          return;
        }
        if (!data.session) {
          if (!cancelled) setError("The confirmation link is missing or has expired.");
          return;
        }
      }

      window.location.replace("/onboarding");
    }

    completeConfirmation();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-6">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center">
        <Logo className="mx-auto h-10 w-10" />
        {error ? (
          <>
            <h1 className="mt-5 text-xl font-semibold">Email confirmation failed</h1>
            <p className="mt-2 text-sm text-muted-foreground">{error}</p>
            <a
              href="/login"
              className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground"
            >
              Go to login
            </a>
          </>
        ) : (
          <>
            <Loader2 className="mx-auto mt-5 h-6 w-6 animate-spin text-primary" />
            <h1 className="mt-4 text-lg font-semibold">Confirming your email...</h1>
          </>
        )}
      </div>
    </div>
  );
}
