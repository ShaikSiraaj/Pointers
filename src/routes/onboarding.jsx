import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Building2, Loader2, Plus, Trash2, ArrowRight, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import Logo from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/AuthContext";
import { createOrganization, seedDemo } from "@/lib/fns/admin";
import { importTaxonomy } from "@/lib/fns/imports";
import ImportCard from "@/components/imports/ImportCard";
import { ORG_TYPES, domainForType, taxonomyFor } from "@/lib/taxonomy";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/onboarding")({
  ssr: false,
  head: () => ({ meta: [{ title: "Create your organization · POINTERS" }] }),
  component: OnboardingPage,
});

function OnboardingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState(null);
  const [seeding, setSeeding] = useState(false);

  const loadDemo = async () => {
    setSeeding(true);
    try {
      await seedDemo();
      window.location.assign("/dashboard");
    } catch (error) {
      toast.error(error.message || "Could not load the demo data.");
      setSeeding(false);
    }
  };
  const [form, setForm] = useState({
    type: "",
    name: "",
    city: "",
    address: "",
    contact_email: user?.email || "",
    departments: [],
    locations: [{ name: "", city: "" }],
  });

  const domain = form.type ? domainForType(form.type) : "";
  const suggested = useMemo(() => (form.type ? taxonomyFor(domain).departments : []), [form.type, domain]);

  const chooseType = (type) => {
    const nextDomain = domainForType(type);
    setForm((current) => ({
      ...current,
      type,
      departments: taxonomyFor(nextDomain).departments,
    }));
  };

  const toggleDepartment = (name) => {
    setForm((current) => ({
      ...current,
      departments: current.departments.includes(name)
        ? current.departments.filter((d) => d !== name)
        : [...current.departments, name],
    }));
  };

  const submit = async () => {
    if (!form.type || form.name.trim().length < 2) {
      toast.error("Choose an organization type and enter its name.");
      return;
    }
    setSaving(true);
    try {
      const result = await createOrganization({
        data: {
          name: form.name,
          type: form.type,
          city: form.city,
          address: form.address,
          contact_email: form.contact_email,
          departments: form.departments,
          locations: form.locations.filter((l) => l.name.trim().length > 1),
        },
      });
      toast.success(`${result.name} is ready`);
      await queryClient.invalidateQueries();
      setCreated(result);
      setStep(4);
    } catch (error) {
      toast.error(error.message || "The organization could not be created.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-5">
          <Logo withWordmark />
          <span className="text-xs text-muted-foreground">Step {step} of 4</span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 py-10">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Set up your organization</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          POINTERS configures categories, departments and escalation rules for your domain. You can change
          everything later in Settings.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-border bg-background p-4">
          <p className="text-sm text-muted-foreground">Just exploring? Load two ready-made demo organizations with sample feedback, issues and tickets.</p>
          <Button type="button" variant="outline" size="sm" onClick={loadDemo} disabled={seeding}>
            {seeding ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Load demo data
          </Button>
        </div>

        <div className="mt-8 rounded-2xl border border-border bg-card p-6 sm:p-8">
          {step === 1 && (
            <div>
              <h2 className="text-lg font-semibold">What kind of organization is this?</h2>
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {ORG_TYPES.map((type) => (
                  <button
                    key={type.value}
                    type="button"
                    onClick={() => chooseType(type.value)}
                    className={cn(
                      "rounded-xl border p-4 text-left transition-colors",
                      form.type === type.value
                        ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                        : "border-border hover:border-primary/30 hover:bg-muted/50"
                    )}
                  >
                    <Building2 className={cn("h-4 w-4", form.type === type.value ? "text-primary" : "text-muted-foreground")} />
                    <p className="mt-2 text-sm font-medium">{type.label}</p>
                    <p className="mt-0.5 text-[11px] uppercase tracking-wider text-muted-foreground">{type.domain}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">Organization details</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="org-name">Organization name</Label>
                  <Input
                    id="org-name"
                    value={form.name}
                    onChange={(event) => setForm({ ...form, name: event.target.value })}
                    placeholder={domain === "retail" ? "e.g. Saffron Retail Group" : "e.g. Sunrise Institute of Technology"}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="city">City</Label>
                  <Input id="city" value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="contact">Contact email</Label>
                  <Input
                    id="contact"
                    value={form.contact_email}
                    onChange={(event) => setForm({ ...form, contact_email: event.target.value })}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="address">Address</Label>
                  <Input
                    id="address"
                    value={form.address}
                    onChange={(event) => setForm({ ...form, address: event.target.value })}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <Label>{domain === "retail" ? "Stores / branches" : "Campuses"}</Label>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, locations: [...form.locations, { name: "", city: "" }] })}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add location
                  </button>
                </div>
                <div className="mt-2 space-y-2">
                  {form.locations.map((location, index) => (
                    <div key={index} className="flex gap-2">
                      <Input
                        value={location.name}
                        placeholder="Location name"
                        onChange={(event) => {
                          const locations = [...form.locations];
                          locations[index] = { ...locations[index], name: event.target.value };
                          setForm({ ...form, locations });
                        }}
                      />
                      <Input
                        value={location.city}
                        placeholder="City"
                        className="max-w-[40%]"
                        onChange={(event) => {
                          const locations = [...form.locations];
                          locations[index] = { ...locations[index], city: event.target.value };
                          setForm({ ...form, locations });
                        }}
                      />
                      {form.locations.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, locations: form.locations.filter((_, i) => i !== index) })}
                          className="rounded-lg px-2 text-muted-foreground hover:text-destructive"
                          aria-label="Remove location"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <h2 className="text-lg font-semibold">Departments that own the work</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Selected from the {domain} template. Unselect any you do not use — you can add more later.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {suggested.map((name) => {
                  const active = form.departments.includes(name);
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => toggleDepartment(name)}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                        active
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border text-muted-foreground hover:border-primary/30"
                      )}
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
              <p className="mt-4 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
                You will be added as Organization Admin for {form.name || "this organization"}.
              </p>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold">Load your issue taxonomy</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {created?.name || "Your organization"} is ready with the {domain} template. Upload your own category
                  sheet to extend or replace it — every row is stored against this organization and used to classify
                  incoming feedback.
                </p>
              </div>
              <ImportCard
                title="Issue taxonomy file"
                description="CSV or Excel. Categories are matched by name, so re-uploading updates them instead of duplicating."
                columns="category, department, subcategories, min_severity, resolution_deadline_hours, escalation_after_hours, sensitive"
                cta="Upload taxonomy"
                uploadExcel
                onImport={(payload) => importTaxonomy({ data: payload })}
              />
            </div>
          )}

          <div className="mt-8 flex items-center justify-between gap-3 border-t border-border pt-5">
            {step === 4 ? (
              <>
                <p className="text-xs text-muted-foreground">
                  Optional — you can import it later from Departments &amp; taxonomy.
                </p>
                <Button onClick={() => navigate({ to: "/dashboard" })}>
                  Continue to dashboard <ArrowRight className="ml-1.5 h-4 w-4" />
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" onClick={() => setStep((s) => Math.max(1, s - 1))} disabled={step === 1}>
                  <ArrowLeft className="mr-1.5 h-4 w-4" /> Back
                </Button>
                {step < 3 ? (
                  <Button
                    onClick={() => setStep((s) => s + 1)}
                    disabled={step === 1 ? !form.type : form.name.trim().length < 2}
                  >
                    Continue <ArrowRight className="ml-1.5 h-4 w-4" />
                  </Button>
                ) : (
                  <Button onClick={submit} disabled={saving}>
                    {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                    Create organization
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}