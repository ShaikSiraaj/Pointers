import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Mic, Star, Volume2 } from "lucide-react";
import Logo from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { getPublicForm, submitPublicFeedback } from "@/lib/fns/public";
import { LANGUAGES, cn } from "@/lib/ui";

export const Route = createFileRoute("/f/$code")({
  head: () => ({ meta: [{ title: "Share your feedback · POINTERS" }] }),
  component: PublicFeedbackForm,
});

function PublicFeedbackForm() {
  const { code } = Route.useParams();
  const form = useQuery({ queryKey: ["public-form", code], queryFn: () => getPublicForm({ data: { code } }) });
  const [values, setValues] = useState({
    text: "",
    rating: 0,
    category: "",
    is_anonymous: false,
    name: "",
    email: "",
    phone: "",
    language: "English",
    source: "WhatsApp-style Text",
  });
  const [reference, setReference] = useState("");
  const [listening, setListening] = useState(false);

  const startVoiceInput = () => {
    const Recognition = typeof window === "undefined"
      ? null
      : window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) return;
    const recognition = new Recognition();
    recognition.lang = values.language === "Telugu" ? "te-IN" : values.language === "Hindi" ? "hi-IN" : "en-IN";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript) setValues((current) => ({
        ...current,
        text: `${current.text}${current.text ? " " : ""}${transcript}`,
      }));
    };
    recognition.start();
  };

  const speakConfirmation = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const messages = {
      Telugu: "మీ అభిప్రాయం నమోదు చేయబడింది",
      Hindi: "आपकी प्रतिक्रिया दर्ज कर ली गई है",
      English: "Thank you. Your feedback has been recorded.",
      Mixed: "Thank you. Your feedback has been recorded.",
    };
    const utterance = new SpeechSynthesisUtterance(messages[values.language]);
    utterance.lang = values.language === "Telugu" ? "te-IN" : values.language === "Hindi" ? "hi-IN" : "en-IN";
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };

  const submit = useMutation({
    mutationFn: () =>
      submitPublicFeedback({
        data: {
          code,
          text: values.text,
          rating: values.rating || undefined,
          category: values.category || undefined,
          is_anonymous: values.is_anonymous,
          name: values.is_anonymous ? undefined : values.name,
          email: values.is_anonymous ? undefined : values.email,
          phone: values.is_anonymous ? undefined : values.phone,
          language: values.language,
          source: values.source,
        },
      }),
    onSuccess: (result) => {
      setReference(result.reference);
      speakConfirmation();
    },
  });

  if (form.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  if (!form.data?.found) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30 px-5">
        <div className="max-w-md rounded-2xl border border-border bg-card p-8 text-center">
          <Logo className="mx-auto h-10 w-10" />
          <h1 className="mt-4 text-lg font-semibold">This feedback link is not valid</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            The link may have expired or the location is no longer active. Please contact the organisation directly.
          </p>
          <Button asChild variant="outline" className="mt-4">
            <Link to="/">Go to POINTERS</Link>
          </Button>
        </div>
      </div>
    );
  }

  const { organization, location, pointName, categories, sources } = form.data;

  return (
    <div className="min-h-screen bg-muted/30 py-10">
      <div className="mx-auto max-w-2xl px-5">
        <div className="flex items-center justify-between">
          <Logo withWordmark />
          <div className="flex items-center gap-2">
            <select
              value={values.language}
              onChange={(event) => setValues((current) => ({ ...current, language: event.target.value }))}
              aria-label="Interface language"
              className="h-9 w-auto"
            >
              <option value="English">English</option>
              <option value="Telugu">తెలుగు</option>
              <option value="Hindi">हिन्दी</option>
              <option value="Mixed">Mixed</option>
            </select>
            <Link to="/track" className="text-xs font-medium text-muted-foreground hover:text-foreground">
              Track
            </Link>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-border bg-card p-6 sm:p-8">
          {reference ? (
            <div className="text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
              <h1 className="mt-3 text-xl font-semibold">Thank you — your feedback is recorded</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Keep this reference to track the response. You can look it up any time on the tracking page.
              </p>
              <div className="mx-auto mt-4 w-fit rounded-lg bg-muted px-4 py-2 font-mono text-lg font-semibold tracking-wide">
                {reference}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Your feedback is analysed by the organisation's team. If you chose anonymous submission, no personal
                details were stored.
              </p>
              <div className="mt-5 flex justify-center gap-2">
                <Button asChild variant="outline">
                  <Link to="/track" search={{ ref: reference }}>Track this reference</Link>
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setReference("");
                    setValues({ ...values, text: "", rating: 0, category: "", source: "WhatsApp-style Text" });
                  }}
                >
                  Submit another
                </Button>
              </div>
            </div>
          ) : (
            <>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">{organization.name}</p>
              <h1 className="mt-1.5 text-2xl font-semibold tracking-tight">Share your feedback</h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {location.name}{location.city ? ` · ${location.city}` : ""}{pointName ? ` · ${pointName}` : ""} — your words go straight to the team
                responsible for fixing the problem.
              </p>

              <form
                className="mt-6 space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (values.text.trim().length < 5) return;
                  submit.mutate();
                }}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="public-text">What would you like to tell us?</Label>
                  <div className="flex justify-end">
                    <Button type="button" size="sm" variant="outline" onClick={startVoiceInput} disabled={listening}>
                      <Mic className={cn("mr-1.5 h-4 w-4", listening && "animate-pulse text-red-500")} />
                      {listening ? "Listening…" : "Voice input"}
                    </Button>
                  </div>
                  <Textarea
                    id="public-text"
                    rows={5}
                    value={values.text}
                    onChange={(event) => setValues({ ...values, text: event.target.value })}
                    placeholder="Describe what happened. You can mention several things at once."
                    maxLength={4000}
                    required
                  />
                  <p className="text-[11px] text-muted-foreground">{values.text.length}/4000 · English, తెలుగు, हिन्दी or mixed</p>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label>Topic (optional)</Label>
                    <select
                      value={values.category}
                      onChange={(event) => setValues({ ...values, category: event.target.value })}
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                    >
                      <option value="">Let the AI decide</option>
                      {categories.map((category) => (
                        <option key={category.name} value={category.name}>{category.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Language</Label>
                    <select
                      value={values.language}
                      onChange={(event) => setValues({ ...values, language: event.target.value })}
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                    >
                      {LANGUAGES.map((language) => (
                        <option key={language} value={language}>{language}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Channel</Label>
                    <select
                      value={values.source}
                      onChange={(event) => setValues({ ...values, source: event.target.value })}
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                    >
                      {["WhatsApp-style Text", "Web Form", "Store Staff", ...(sources || [])]
                        .filter((source, index, all) => all.indexOf(source) === index)
                        .map((source) => (
                          <option key={source} value={source}>{source}</option>
                        ))}
                    </select>
                  </div>
                </div>

                <div>
                  <Label className="text-xs">Rating</Label>
                  <div className="mt-1 flex gap-1">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setValues({ ...values, rating: value === values.rating ? 0 : value })}
                        aria-label={`${value} star`}
                      >
                        <Star
                          className={cn(
                            "h-7 w-7",
                            value <= values.rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"
                          )}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center gap-2 rounded-lg border border-border px-3 py-2.5">
                  <Switch
                    checked={values.is_anonymous}
                    onCheckedChange={(checked) => setValues({ ...values, is_anonymous: checked })}
                  />
                  <span className="text-xs font-medium">Submit anonymously — no name or contact details stored</span>
                </label>

                {!values.is_anonymous && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Input placeholder="Name" value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} />
                    <Input placeholder="Email" value={values.email} onChange={(event) => setValues({ ...values, email: event.target.value })} />
                    <Input placeholder="Phone" value={values.phone} onChange={(event) => setValues({ ...values, phone: event.target.value })} />
                  </div>
                )}

                {submit.error && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">
                    {submit.error.message || "Your feedback could not be submitted. Please try again."}
                  </p>
                )}

                <Button type="submit" className="w-full" disabled={submit.isPending || values.text.trim().length < 5}>
                  {submit.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                  Submit feedback
                </Button>
                <p className="text-center text-[10px] text-muted-foreground">
                  Powered by POINTERS · your feedback is analysed to route it to the right team.
                </p>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}