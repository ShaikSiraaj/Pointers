import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import QRCode from "qrcode";
import { Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import Logo from "@/components/Logo";
import { getPublicForm } from "@/lib/fns/public";

export const Route = createFileRoute("/feedback-poster/$code")({
  head: () => ({ meta: [{ title: "Feedback poster · POINTERS" }] }),
  component: FeedbackPosterPage,
});

function FeedbackPosterPage() {
  const { code } = Route.useParams();
  const form = useQuery({
    queryKey: ["feedback-poster", code],
    queryFn: () => getPublicForm({ data: { code } }),
  });
  const [qr, setQr] = useState("");
  const [qrError, setQrError] = useState("");

  useEffect(() => {
    let active = true;
    if (typeof window === "undefined") return undefined;
    const url = `${window.location.origin}/f/${code}`;
    QRCode.toDataURL(url, { width: 360, margin: 2, errorCorrectionLevel: "M" })
      .then((dataUrl) => {
        if (active) setQr(dataUrl);
      })
      .catch((error) => {
        if (active) setQrError(error?.message || "Could not generate the feedback QR code.");
      });
    return () => {
      active = false;
    };
  }, [code]);

  if (form.isLoading) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  }
  if (!form.data?.found) {
    return (
      <main className="mx-auto max-w-lg p-8 text-center">
        <h1 className="text-xl font-semibold">This feedback link is unavailable</h1>
        <p className="mt-2 text-sm text-muted-foreground">The location or feedback point may have been deactivated.</p>
        <Button asChild variant="outline" className="mt-4"><Link to="/">Go to POINTERS</Link></Button>
      </main>
    );
  }

  const { organization, location, pointName } = form.data;
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center p-6 text-center print:min-h-0 print:max-w-none print:p-0">
      <div className="mb-5 flex w-full items-center justify-between print:hidden">
        <Link to="/locations" className="text-sm text-primary hover:underline">Back to locations</Link>
        <Button onClick={() => window.print()} disabled={!qr}>
          <Printer className="mr-2 h-4 w-4" /> Print poster
        </Button>
      </div>
      <section className="w-full rounded-3xl border border-border bg-card px-8 py-10 shadow-card print:rounded-none print:border-0 print:shadow-none">
        <Logo withWordmark className="mx-auto" />
        <p className="mt-8 text-sm font-semibold uppercase tracking-[0.18em] text-primary">{organization.name}</p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight">Your feedback matters</h1>
        <p className="mt-3 text-lg text-muted-foreground">{location.name}{pointName ? ` · ${pointName}` : ""}</p>
        <p className="mt-2 text-sm text-muted-foreground">Scan the QR code to share feedback with the team.</p>
        {qr ? (
          <img src={qr} alt={`Feedback QR code for ${location.name}`} className="mx-auto mt-6 h-80 w-80 max-w-full" />
        ) : qrError ? (
          <p role="alert" className="mt-6 text-sm text-destructive">{qrError}</p>
        ) : (
          <div className="mx-auto mt-6 flex h-80 w-80 max-w-full items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        )}
        <p className="mt-5 break-all font-mono text-xs text-muted-foreground">/f/{code}</p>
      </section>
    </main>
  );
}
