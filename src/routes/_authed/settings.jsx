import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { AlarmClock, Brain, Building2, Database, KeyRound, Loader2, RefreshCw, ShieldCheck, UserRound, Zap } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resetDemo, saveSettings, seedDemo, updateProfile } from "@/lib/fns/admin";
import { testMlConnection } from "@/lib/fns/ai";
import { usePermissions, useWorkspace } from "@/lib/WorkspaceContext";
import { DEFAULT_THRESHOLDS, DEFAULT_WEIGHTS } from "@/lib/taxonomy";
import { updatePassword } from "@/lib/auth";

export const Route = createFileRoute("/_authed/settings")({
  head: () => ({ meta: [{ title: "Settings · POINTERS" }] }),
  component: SettingsPage,
});

function Section({ icon: Icon, title, description, children }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
      <div className="flex items-start gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </span>
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </div>
  );
}

function SettingsPage() {
  const { org, profile, refresh } = useWorkspace();
  const { isAdmin } = usePermissions();
  const [profileForm, setProfileForm] = useState({ full_name: "", job_title: "", phone: "" });
  const [orgForm, setOrgForm] = useState({ name: "", city: "", address: "", contact_email: "", sla_hours: 48, retention_days: 730 });
  const [memberPasswordForm, setMemberPasswordForm] = useState({
    default_member_password: "",
    clear_default_member_password: false,
  });
  const [hasDefaultMemberPassword, setHasDefaultMemberPassword] = useState(false);
  const [accountPasswordForm, setAccountPasswordForm] = useState({ password: "", confirm: "" });
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS);
  const [thresholds, setThresholds] = useState(DEFAULT_THRESHOLDS);
  const [ai, setAi] = useState({ ai_provider: "builtin", external_api_url: "" });
  const [escalation, setEscalation] = useState({
    warning_percentage: 75,
    critical_acknowledgement_hours: 2,
    repeat_complaint_threshold: 3,
    repeat_complaint_lookback_days: 7,
    l3_sla_multiplier: 2,
    l2_to_l3_hours: 24,
    pause_sla_on_hold: true,
  });
  const [mlResult, setMlResult] = useState(null);

  useEffect(() => {
    if (profile) setProfileForm({ full_name: profile.full_name || "", job_title: profile.job_title || "", phone: "" });
  }, [profile]);

  useEffect(() => {
    if (org) {
      setOrgForm({
        name: org.name || "",
        city: org.city || "",
        address: org.address || "",
        contact_email: org.contact_email || "",
        sla_hours: org.sla_hours || 48,
        retention_days: org.retention_days || 730,
      });
      setMemberPasswordForm({ default_member_password: "", clear_default_member_password: false });
      setHasDefaultMemberPassword(Boolean(org.has_default_member_password));
      setWeights({ ...DEFAULT_WEIGHTS, ...(org.priority_weights || {}) });
      setThresholds({ ...DEFAULT_THRESHOLDS, ...(org.priority_thresholds || {}) });
      setAi({ ai_provider: org.ai_provider || "builtin", external_api_url: org.external_api_url || "" });
      setEscalation({
        warning_percentage: 75,
        critical_acknowledgement_hours: 2,
        repeat_complaint_threshold: 3,
        repeat_complaint_lookback_days: 7,
        l3_sla_multiplier: 2,
        l2_to_l3_hours: 24,
        pause_sla_on_hold: true,
        ...(org.escalation_config || {}),
      });
    }
  }, [org]);

  const profileMutation = useMutation({
    mutationFn: () => updateProfile({ data: profileForm }),
    onSuccess: async () => {
      toast.success("Profile updated");
      await refresh();
    },
    onError: (error) => toast.error(error.message || "Could not update your profile"),
  });

  const orgMutation = useMutation({
    mutationFn: () => saveSettings({ data: { ...orgForm, ...memberPasswordForm } }),
    onSuccess: async (result) => {
      toast.success("Organization settings saved");
      setMemberPasswordForm({ default_member_password: "", clear_default_member_password: false });
      setHasDefaultMemberPassword(result.has_default_member_password);
      await refresh();
    },
    onError: (error) => toast.error(error.message || "Could not save settings"),
  });

  const escalationMutation = useMutation({
    mutationFn: () => saveSettings({ data: { escalation_config: escalation } }),
    onSuccess: async () => {
      toast.success("Escalation policy saved");
      await refresh();
    },
    onError: (error) => toast.error(error.message || "Could not save escalation policy"),
  });

  const scoringMutation = useMutation({
    mutationFn: () =>
      saveSettings({
        data: {
          priority_weights: weights,
          priority_thresholds: thresholds,
        },
      }),
    onSuccess: async () => {
      toast.success("Priority model saved");
      await refresh();
    },
    onError: (error) => toast.error(error.message || "Weights must add up to 1.00"),
  });

  const aiMutation = useMutation({
    mutationFn: () => saveSettings({ data: ai }),
    onSuccess: async () => {
      toast.success("AI provider saved");
      await refresh();
    },
    onError: (error) => toast.error(error.message || "Could not save the provider"),
  });

  const accountPasswordMutation = useMutation({
    mutationFn: async () => {
      if (accountPasswordForm.password.length < 12) {
        throw new Error("Choose a password with at least 12 characters.");
      }
      if (accountPasswordForm.password !== accountPasswordForm.confirm) {
        throw new Error("Passwords do not match.");
      }
      await updatePassword(accountPasswordForm.password);
    },
    onSuccess: () => {
      toast.success("Your password has been updated");
      setAccountPasswordForm({ password: "", confirm: "" });
    },
    onError: (error) => toast.error(error.message || "Could not update your password"),
  });

  const testMl = useMutation({
    mutationFn: () => testMlConnection({ data: { url: ai.external_api_url } }),
    onSuccess: (result) => setMlResult(result),
    onError: (error) => setMlResult({ ok: false, message: error.message }),
  });

  const seed = useMutation({
    mutationFn: () => seedDemo(),
    onSuccess: (result) => {
      toast.success(
        result.created ? `${result.created} demo organizations created` : "Demo organizations already exist"
      );
      window.location.assign("/dashboard");
    },
    onError: (error) => toast.error(error.message || "Could not load demo data"),
  });

  const reset = useMutation({
    mutationFn: () => resetDemo(),
    onSuccess: () => {
      toast.success("Demo data reset");
      window.location.assign("/dashboard");
    },
    onError: (error) => toast.error(error.message || "Could not reset demo data"),
  });

  const weightTotal = Object.values(weights).reduce((a, b) => a + Number(b), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description="Profile, organization configuration, the priority model and the AI provider."
      />

      <Section icon={UserRound} title="Your profile" description="Shown on tickets, comments and audit history.">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label className="text-xs">Full name</Label>
            <Input value={profileForm.full_name} onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })} className="h-9 text-sm" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Job title</Label>
            <Input value={profileForm.job_title} onChange={(e) => setProfileForm({ ...profileForm, job_title: e.target.value })} className="h-9 text-sm" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Phone</Label>
            <Input value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} className="h-9 text-sm" />
          </div>
        </div>
        <Button size="sm" className="mt-3" onClick={() => profileMutation.mutate()} disabled={profileMutation.isPending}>
          {profileMutation.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />} Save profile
        </Button>
      </Section>

      {isAdmin && (
        <>
          <Section icon={Building2} title="Organization" description="Name, contact and resolution policy.">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Organization name</Label>
                <Input value={orgForm.name} onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })} className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Contact email</Label>
                <Input value={orgForm.contact_email} onChange={(e) => setOrgForm({ ...orgForm, contact_email: e.target.value })} className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">City</Label>
                <Input value={orgForm.city} onChange={(e) => setOrgForm({ ...orgForm, city: e.target.value })} className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Address</Label>
                <Input value={orgForm.address} onChange={(e) => setOrgForm({ ...orgForm, address: e.target.value })} className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Default SLA (hours)</Label>
                <Input type="number" value={orgForm.sla_hours} onChange={(e) => setOrgForm({ ...orgForm, sla_hours: Number(e.target.value) })} className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Data retention (days)</Label>
                <Input type="number" value={orgForm.retention_days} onChange={(e) => setOrgForm({ ...orgForm, retention_days: Number(e.target.value) })} className="h-9 text-sm" />
              </div>
            </div>
            <Button size="sm" className="mt-3" onClick={() => orgMutation.mutate()} disabled={orgMutation.isPending}>
              {orgMutation.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />} Save organization
            </Button>
          </Section>

          <Section
            icon={KeyRound}
            title="Default password for new members"
            description="Used for newly created member accounts in this organization."
          >
            <div className="max-w-xl space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Organization default password</Label>
                <Input
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  value={memberPasswordForm.default_member_password}
                  onChange={(e) => setMemberPasswordForm({
                    ...memberPasswordForm,
                    default_member_password: e.target.value,
                    clear_default_member_password: false,
                  })}
                  placeholder="Leave blank to keep the current setting"
                  className="h-9 text-sm"
                />
              </div>
              <p className="text-[11px] text-muted-foreground">
                {hasDefaultMemberPassword
                  ? "A default password is configured. A new value replaces it; existing members are not affected."
                  : "No default is configured. New members will get individual randomly generated passwords."}
              </p>
              <label className="flex items-start gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={memberPasswordForm.clear_default_member_password}
                  onChange={(e) => setMemberPasswordForm({
                    default_member_password: "",
                    clear_default_member_password: e.target.checked,
                  })}
                />
                Clear the configured default and use unique generated passwords for new members
              </label>
              <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[11px] text-muted-foreground">
                For account security, unique passwords are safer. If you configure a default, the same password is
                assigned to each new member until you change or clear it. It is encrypted at rest; members can change
                their own password in their Settings page.
              </p>
              <Button size="sm" onClick={() => orgMutation.mutate()} disabled={orgMutation.isPending}>
                {orgMutation.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Save organization password
              </Button>
            </div>
          </Section>

          <Section icon={AlarmClock} title="Escalation policy" description="Branch-aware SLA warnings, repeat complaint patterns and executive escalation.">
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ["warning_percentage", "SLA warning (%)", 1, 100],
                ["critical_acknowledgement_hours", "Critical acknowledgement (hours)", 1, 168],
                ["repeat_complaint_threshold", "Repeat complaint threshold", 2, 100],
                ["repeat_complaint_lookback_days", "Repeat lookback (days)", 1, 365],
                ["l3_sla_multiplier", "L3 SLA multiplier", 1, 10],
                ["l2_to_l3_hours", "L2 to L3 timeout (hours)", 1, 720],
              ].map(([key, label, min, max]) => (
                <div key={key} className="space-y-1">
                  <Label className="text-xs">{label}</Label>
                  <Input
                    type="number"
                    min={min}
                    max={max}
                    value={escalation[key]}
                    onChange={(e) => setEscalation({ ...escalation, [key]: Number(e.target.value) })}
                    className="h-9 text-sm"
                  />
                </div>
              ))}
            </div>
            <label className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={escalation.pause_sla_on_hold}
                onChange={(e) => setEscalation({ ...escalation, pause_sla_on_hold: e.target.checked })}
              />
              Pause SLA while a ticket is On Hold
            </label>
            <Button size="sm" className="mt-3" onClick={() => escalationMutation.mutate()} disabled={escalationMutation.isPending}>
              {escalationMutation.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />} Save escalation policy
            </Button>
          </Section>

          <Section
            icon={Zap}
            title="Priority scoring model"
            description="Score = 100 × (severity·w1 + frequency·w2 + trend·w3 + impact·w4 + actionability·w5). Weights must total 1.00."
          >
            <div className="grid gap-3 sm:grid-cols-5">
              {Object.keys(weights).map((key) => (
                <div key={key} className="space-y-1">
                  <Label className="text-xs capitalize">{key}</Label>
                  <Input
                    type="number"
                    step="0.05"
                    min="0"
                    max="1"
                    value={weights[key]}
                    onChange={(e) => setWeights({ ...weights, [key]: Number(e.target.value) })}
                    className="h-9 text-sm"
                  />
                </div>
              ))}
            </div>
            <p className={`mt-2 text-[11px] ${Math.abs(weightTotal - 1) > 0.01 ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`}>
              Current total: {weightTotal.toFixed(2)}
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {Object.keys(thresholds).map((key) => (
                <div key={key} className="space-y-1">
                  <Label className="text-xs capitalize">{key} up to</Label>
                  <Input
                    type="number"
                    value={thresholds[key]}
                    onChange={(e) => setThresholds({ ...thresholds, [key]: Number(e.target.value) })}
                    className="h-9 text-sm"
                  />
                </div>
              ))}
            </div>
            <Button size="sm" className="mt-3" onClick={() => scoringMutation.mutate()} disabled={scoringMutation.isPending}>
              {scoringMutation.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />} Save priority model
            </Button>
          </Section>

          <Section
            icon={Brain}
            title="AI analysis provider"
            description="Built-in engine, an external Python/FastAPI model, or both. The external model is only used once a valid endpoint is configured and tested."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Provider</Label>
                <select
                  value={ai.ai_provider}
                  onChange={(e) => setAi({ ...ai, ai_provider: e.target.value })}
                  className="h-9 w-full rounded-lg border border-border bg-background px-2 text-sm"
                >
                  <option value="builtin">Built-in AI engine</option>
                  <option value="external">External Python ML API</option>
                  <option value="hybrid">Hybrid (built-in + external)</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">External endpoint base URL</Label>
                <Input
                  value={ai.external_api_url}
                  onChange={(e) => setAi({ ...ai, external_api_url: e.target.value })}
                  placeholder="https://your-model.example.com"
                  className="h-9 text-sm"
                />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => aiMutation.mutate()} disabled={aiMutation.isPending}>
                {aiMutation.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />} Save provider
              </Button>
              <Button size="sm" variant="outline" onClick={() => testMl.mutate()} disabled={!ai.external_api_url || testMl.isPending}>
                {testMl.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />} Test connection
              </Button>
            </div>
            {mlResult && (
              <p className={`mt-2 rounded-lg px-3 py-2 text-[11px] ${mlResult.ok ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300"}`}>
                {mlResult.message}
              </p>
            )}
            <div className="mt-3 rounded-lg bg-muted/60 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
              Expected contract: <code>POST /predict</code>, <code>POST /predict-batch</code>,{" "}
              <code>POST /detect-emerging</code>, <code>GET /health</code>. Predictions return issue category, severity,
              actionability and confidence. The original R5 issue IDs (IT01–IT30, NI01–NI03) can be mapped through the
              category names configured in this organization.
            </div>
          </Section>

          <Section
            icon={Database}
            title="Demonstration data"
            description="Two clearly labelled demo organizations with realistic feedback, issues and tickets. Never mixed with real customer or student data."
          >
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => seed.mutate()} disabled={seed.isPending}>
                {seed.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Database className="mr-1.5 h-3.5 w-3.5" />}
                Load demo organizations
              </Button>
              <Button size="sm" variant="outline" onClick={() => reset.mutate()} disabled={reset.isPending}>
                {reset.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
                Reset demo data
              </Button>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              Resetting deletes and regenerates only the demo organizations. Real organizations are never touched.
            </p>
          </Section>
        </>
      )}

      <Section icon={KeyRound} title="Change your password" description="Update the password you use to sign in to this account.">
        <div className="grid max-w-xl gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-xs">New password</Label>
            <Input
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              value={accountPasswordForm.password}
              onChange={(e) => setAccountPasswordForm({ ...accountPasswordForm, password: e.target.value })}
              className="h-9 text-sm"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Confirm new password</Label>
            <Input
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              value={accountPasswordForm.confirm}
              onChange={(e) => setAccountPasswordForm({ ...accountPasswordForm, confirm: e.target.value })}
              className="h-9 text-sm"
            />
          </div>
        </div>
        <Button
          size="sm"
          className="mt-3"
          onClick={() => accountPasswordMutation.mutate()}
          disabled={!accountPasswordForm.password || accountPasswordMutation.isPending}
        >
          {accountPasswordMutation.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
          Update password
        </Button>
      </Section>

      <Section icon={ShieldCheck} title="Security & privacy" description="How this workspace protects the people who speak up.">
        <ul className="space-y-2 text-xs text-muted-foreground">
          <li>• Organization isolation is enforced on every record, not just in the interface.</li>
          <li>• Anonymous feedback stores no name, email or phone number at all.</li>
          <li>• Sensitive categories are stored as restricted and hidden from unauthorised roles.</li>
          <li>• AI analysis output is validated before saving and never executes database operations.</li>
          <li>• Every routing, ticket and settings change is written to the audit log.</li>
          <li>• Retention: feedback older than {org?.retention_days || 730} days can be purged by an administrator.</li>
        </ul>
      </Section>
    </div>
  );
}