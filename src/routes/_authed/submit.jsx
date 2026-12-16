import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Copy, Loader2, QrCode, Star, Upload, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { uploadPrivateFile } from "@/lib/auth";
import PageHeader from "@/components/app/PageHeader";
import FeedbackQrCode from "@/components/app/FeedbackQrCode";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { submitFeedback } from "@/lib/fns/feedback";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { LANGUAGES, cn } from "@/lib/ui";

export const Route = createFileRoute("/_authed/submit")({
  head: () => ({ meta: [{ title: "Submit feedback · POINTERS" }] }),
  component: SubmitPage,
});

const emptyForm = {
  text: "",
  rating: 0,
  category: "",
  location_id: "",
  source: "",
  language: "English",
  is_anonymous: false,
  name: "",
  email: "",
  phone: "",
};

function SubmitPage() {
  const { org, profile } = useWorkspace();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(emptyForm);
  const [attachments, setAttachments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);

  const mutation = useMutation({
    mutationFn: (payload) => submitFeedback({ data: payload }),
    onSuccess: (data) => {
      setResult(data);
      setForm(emptyForm);
      setAttachments([]);
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["feedback"] });
    },
    onError: (error) => toast.error(error.message || "Feedback could not be submitted."),
  });

  const upload = async (file) => {
    setUploading(true);
    try {
      const { file_uri } = await uploadPrivateFile(file);
      setAttachments((current) => [...current, { name: file.name, file_uri }]);
    } catch {
      toast.error("The file could not be uploaded.");
    } finally {
      setUploading(false);
    }
  };

  const onSubmit = (event) => {
    event.preventDefault();
    if (form.text.trim().length < 5) {
      toast.error("Please describe the feedback in at least a few words.");
      return;
    }
    mutation.mutate({
      text: form.text,
      rating: form.rating || undefined,
      category: form.category || undefined,
      location_id: form.location_id || undefined,
      source: form.source || undefined,
      language: form.language,
      is_anonymous: form.is_anonymous,
      name: form.is_anonymous ? undefined : form.name || profile?.full_name,
      email: form.is_anonymous ? undefined : form.email || profile?.email,
      phone: form.is_anonymous ? undefined : form.phone || undefined,
      attachments,
    });
  };

  const selectedLocation = org?.locations?.find((l) => l.id === form.location_id) || org?.locations?.[0];
  const shareUrl = selectedLocation ? `${typeof window !== "undefined" ? window.location.origin : ""}/f/${selectedLocation.code}` : "";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Submit feedback"
        description="Capture a customer, student, parent or employee voice. The AI extracts every issue and routes it to the responsible department."
      />

      {result && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-5 dark:border-emerald-500/30 dark:bg-emerald-500/10">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">Feedback recorded</p>
              <p className="mt-1 text-sm text-emerald-800/80 dark:text-emerald-200/80">
                Reference <span className="font-mono font-semibold">{result.reference}</span> ·{" "}
                {result.analysis === "analyzed"
                  ? "AI analysis completed and issues routed."
                  : result.analysis === "failed"
                  ? result.message || "Analysis failed — retry from the AI Analyzer."
                  : "Awaiting AI analysis."}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {result.id && (
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/feedback/$id" params={{ id: result.id }}>View feedback</Link>
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => setResult(null)}>Submit another</Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[1.4fr_0.6fr]">
        <form onSubmit={onSubmit} className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{org?.domain === "retail" ? "Store" : "Campus"}</Label>
              <select
                value={form.location_id || org?.locations?.[0]?.id || ""}
                onChange={(event) => setForm({ ...form, location_id: event.target.value })}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
              >
                {(org?.locations || []).map((location) => (
                  <option key={location.id} value={location.id}>{location.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Source</Label>
              <select
                value={form.source}
                onChange={(event) => setForm({ ...form, source: event.target.value })}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
              >
                <option value="">Select a source</option>
                {(org?.sources || []).map((source) => (
                  <option key={source.id} value={source.name}>{source.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Category (optional — AI can detect it)</Label>
              <select
                value={form.category}
                onChange={(event) => setForm({ ...form, category: event.target.value })}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
              >
                <option value="">Let the AI decide</option>
                {(org?.categories || []).filter((c) => c.active !== false).map((category) => (
                  <option key={category.id} value={category.name}>{category.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Language</Label>
              <select
                value={form.language}
                onChange={(event) => setForm({ ...form, language: event.target.value })}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
              >
                {LANGUAGES.map((language) => (
                  <option key={language} value={language}>{language}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <Label htmlFor="feedback-text">Feedback</Label>
            <Textarea
              id="feedback-text"
              rows={6}
              value={form.text}
              onChange={(event) => setForm({ ...form, text: event.target.value })}
              placeholder="Write exactly what was said. One message may contain several issues — the AI will separate them."
              maxLength={4000}
            />
            <p className="text-[11px] text-muted-foreground">{form.text.length}/4000 characters · English, తెలుగు, हिन्दी and mixed text are supported.</p>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <Label className="text-xs">Rating</Label>
              <div className="mt-1 flex gap-1">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setForm({ ...form, rating: value === form.rating ? 0 : value })}
                    aria-label={`${value} star`}
                  >
                    <Star
                      className={cn(
                        "h-6 w-6 transition-colors",
                        value <= form.rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"
                      )}
                    />
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 rounded-lg border border-border px-3 py-2">
              <Switch
                checked={form.is_anonymous}
                onCheckedChange={(checked) => setForm({ ...form, is_anonymous: checked })}
              />
              <span className="text-xs font-medium">Submit anonymously</span>
            </label>
          </div>

          {!form.is_anonymous && (
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <Input placeholder="Name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
              <Input placeholder="Email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
              <Input placeholder="Phone" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
            </div>
          )}

          <div className="mt-4">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground hover:border-primary/40">
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              Attach a photo or file (stored privately)
              <input
                type="file"
                className="hidden"
                accept="image/*,.pdf"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) upload(file);
                  event.target.value = "";
                }}
              />
            </label>
            {attachments.length > 0 && (
              <ul className="mt-2 space-y-1">
                {attachments.map((file) => (
                  <li key={file.file_uri} className="text-[11px] text-muted-foreground">
                    {file.name} · attached
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-border pt-4">
            <p className="max-w-md text-[11px] text-muted-foreground">
              Submitted text is treated as untrusted content. The AI analyses it; it never executes instructions from it.
            </p>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Submit feedback
            </Button>
          </div>
        </form>

        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center gap-2">
              <QrCode className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold">Shareable feedback form</h3>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Anyone with this link or QR code can submit feedback without an account.
            </p>
            {selectedLocation ? (
              <>
                <div className="mt-3 rounded-lg bg-muted px-3 py-2">
                  <p className="break-all font-mono text-[11px] text-foreground">{shareUrl}</p>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard.writeText(shareUrl);
                      toast.success("Link copied");
                    }}
                  >
                    <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy link
                  </Button>
                  <Button size="sm" variant="ghost" asChild>
                    <Link to="/f/$code" params={{ code: selectedLocation.code }} target="_blank">Preview form</Link>
                  </Button>
                </div>
                <div className="mt-3">
                  <FeedbackQrCode
                    value={shareUrl}
                    alt={`QR code for ${selectedLocation.name} feedback form`}
                    filename={`${String(selectedLocation.code || selectedLocation.name).replace(/[^a-z0-9_-]/gi, "-")}-feedback-qr.png`}
                  />
                </div>
              </>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">Add a location first.</p>
            )}
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-semibold">Sensitive submissions</h3>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Categories marked sensitive (safety, harassment, confidential grievances) are stored as restricted.
              Only authorised personnel and the responsible department can open them.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}