import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { Copy, Loader2, MapPin, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import StatusBadge from "@/components/app/StatusBadge";
import FeedbackQrCode from "@/components/app/FeedbackQrCode";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  saveFeedbackPoint,
  saveLocationDailyMetric,
  saveLocationDepartmentAssignment,
  saveOperationalEvent,
  saveLocation,
} from "@/lib/fns/admin";
import { importLocations } from "@/lib/fns/imports";
import ImportCard from "@/components/imports/ImportCard";
import { usePermissions, useWorkspace } from "@/lib/WorkspaceContext";

export const Route = createFileRoute("/_authed/locations")({
  head: () => ({ meta: [{ title: "Stores & campuses · POINTERS" }] }),
  component: LocationsPage,
});

const empty = { id: "", name: "", city: "", address: "", type: "store", active: true, region: "", cluster: "", manager_email: "", area_manager_email: "", regional_head_email: "" };

function LocationsPage() {
  const { org, profile, refresh } = useWorkspace();
  const { isManager, isOrganizationWideManager } = usePermissions();
  const [form, setForm] = useState(empty);
  const [assignmentLocationId, setAssignmentLocationId] = useState("");
  const [assignmentDrafts, setAssignmentDrafts] = useState({});
  const [pointNames, setPointNames] = useState({});
  const [eventTitles, setEventTitles] = useState({});
  const [metricDrafts, setMetricDrafts] = useState({});
  const label = org?.domain === "retail" ? "Stores" : "Campuses";

  const mutation = useMutation({
    mutationFn: () =>
      saveLocation({
        data: {
          id: form.id || undefined,
          name: form.name,
          city: form.city,
          address: form.address,
          type: form.type,
          active: form.active,
          region: form.region,
          cluster: form.cluster,
          manager_email: form.manager_email,
          area_manager_email: form.area_manager_email,
          regional_head_email: form.regional_head_email,
        },
      }),
    onSuccess: async () => {
      toast.success(form.id ? "Location updated" : "Location added");
      setForm(empty);
      await refresh();
    },
    onError: (error) => toast.error(error.message || "Could not save the location"),
  });
  const assignmentMutation = useMutation({
    mutationFn: (data) => saveLocationDepartmentAssignment({ data }),
    onSuccess: async () => {
      toast.success("Branch owner assignment saved");
      await refresh();
    },
    onError: (error) => toast.error(error.message || "Could not save the assignment"),
  });
  const pointMutation = useMutation({
    mutationFn: (data) => saveFeedbackPoint({ data }),
    onSuccess: async (point) => {
      toast.success(`Feedback point "${point.name}" added`);
      setPointNames((current) => ({ ...current, [point.location_id]: "" }));
      await refresh();
    },
    onError: (error) => toast.error(error.message || "Could not add the feedback point"),
  });
  const eventMutation = useMutation({
    mutationFn: (data) => saveOperationalEvent({ data }),
    onSuccess: async (event) => {
      toast.success(`Operational change "${event.title}" logged`);
      setEventTitles((current) => ({ ...current, [event.location_id]: "" }));
      await refresh();
    },
    onError: (error) => toast.error(error.message || "Could not log the operational change"),
  });
  const metricMutation = useMutation({
    mutationFn: (data) => saveLocationDailyMetric({ data }),
    onSuccess: async () => {
      toast.success("Daily transaction count saved");
      await refresh();
    },
    onError: (error) => toast.error(error.message || "Could not save the transaction count"),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${label} & locations`}
        description="Every location gets its own feedback form link and its own complaint baselines for emerging issue detection."
      />

      {isOrganizationWideManager && (
        <ImportCard
          title={`Bulk import ${label.toLowerCase()}`}
          description="Upload a CSV or Excel sheet to create or update many branches at once. Rows are matched by code first, then by name."
          columns="name, code, city, address, type, active, region, cluster, manager_email, area_manager_email, regional_head_email"
          cta="Import branches"
          onImport={async (payload) => {
            const summary = await importLocations({ data: payload });
            await refresh();
            return summary;
          }}
        />
      )}

      <div className="grid gap-4 xl:grid-cols-[1.4fr_0.6fr]">
        <div className="grid gap-3 sm:grid-cols-2">
          {(org?.locations || []).map((location) => {
            const url = typeof window !== "undefined" ? `${window.location.origin}/f/${location.code}` : `/f/${location.code}`;
            const locationPoints = (org?.feedback_points || []).filter(
              (point) => point.location_id === location.id && point.active !== false
            );
            return (
              <div key={location.id} className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <MapPin className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold">{location.name}</p>
                      <p className="text-[11px] text-muted-foreground">{location.city || "—"} · {location.code}</p>
                      {(location.region || location.cluster) && (
                        <p className="text-[10px] text-muted-foreground">{location.region || "—"} / {location.cluster || "—"}</p>
                      )}
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        Manager: {location.manager_email || profile?.email || "Organization Admin"}
                      </p>
                    </div>
                  </div>
                  <StatusBadge kind="ticket" value={location.active === false ? "inactive" : "active"} />
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <code className="flex-1 truncate rounded-md bg-muted px-2 py-1 text-[10px] text-muted-foreground">{url}</code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(url);
                      toast.success("Feedback link copied");
                    }}
                    className="rounded-md p-1.5 text-muted-foreground hover:text-primary"
                    aria-label="Copy feedback link"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-3 flex justify-center border-t border-border pt-3">
                  <FeedbackQrCode
                    value={url}
                    alt={`QR code for ${location.name} feedback form`}
                    filename={`${String(location.code || location.name).replace(/[^a-z0-9_-]/gi, "-")}-feedback-qr.png`}
                    size={144}
                  />
                </div>
                <div className="mt-2 text-center">
                  <Button asChild size="sm" variant="ghost">
                    <Link to="/feedback-poster/$code" params={{ code: location.code }} target="_blank" rel="noreferrer">
                      Print feedback poster
                    </Link>
                  </Button>
                </div>
                {locationPoints.length > 0 && (
                  <div className="mt-4 space-y-3 border-t border-border pt-3">
                    <p className="text-xs font-semibold">Feedback points</p>
                    {locationPoints.map((point) => {
                      const pointUrl = typeof window !== "undefined"
                        ? `${window.location.origin}/f/${point.public_code}`
                        : `/f/${point.public_code}`;
                      return (
                        <div key={point.id} className="rounded-lg bg-muted/40 p-3 text-center">
                          <p className="text-xs font-medium">{point.name}</p>
                          <FeedbackQrCode
                            value={pointUrl}
                            alt={`QR code for ${point.name} feedback`}
                            filename={`${String(point.name).replace(/[^a-z0-9_-]/gi, "-")}-feedback-qr.png`}
                            size={128}
                          />
                          <Button asChild size="sm" variant="ghost" className="mt-1">
                            <Link to="/feedback-poster/$code" params={{ code: point.public_code }} target="_blank" rel="noreferrer">
                              Print table poster
                            </Link>
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
                {isManager && (
                  <div className="mt-3 space-y-2 border-t border-border pt-3">
                    <p className="text-xs font-semibold">Daily transaction volume</p>
                    <p className="text-[10px] text-muted-foreground">Complete daily records are required before a transaction-normalized complaint rate is shown.</p>
                    <div className="flex gap-2">
                      <Input
                        type="date"
                        aria-label={`Transaction date at ${location.name}`}
                        value={metricDrafts[location.id]?.metric_date || new Date().toISOString().slice(0, 10)}
                        onChange={(event) => setMetricDrafts((current) => ({
                          ...current,
                          [location.id]: { ...current[location.id], metric_date: event.target.value },
                        }))}
                        className="h-8 text-xs"
                      />
                      <Input
                        type="number"
                        min="0"
                        step="1"
                        aria-label={`Transaction count at ${location.name}`}
                        placeholder="Transactions"
                        value={metricDrafts[location.id]?.transaction_count || ""}
                        onChange={(event) => setMetricDrafts((current) => ({
                          ...current,
                          [location.id]: { ...current[location.id], transaction_count: event.target.value },
                        }))}
                        className="h-8 text-xs"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!metricDrafts[location.id]?.transaction_count || metricMutation.isPending}
                        onClick={() => metricMutation.mutate({
                          location_id: location.id,
                          metric_date: metricDrafts[location.id].metric_date || new Date().toISOString().slice(0, 10),
                          transaction_count: Number(metricDrafts[location.id].transaction_count),
                        })}
                      >
                        Save
                      </Button>
                    </div>
                  </div>
                )}
                {isManager && (
                  <div className="mt-3 space-y-2 border-t border-border pt-3">
                    <p className="text-xs font-semibold">Add a feedback point</p>
                    <div className="flex gap-2">
                      <Input
                        aria-label={`New feedback point at ${location.name}`}
                        placeholder="e.g. Main entrance"
                        value={pointNames[location.id] || ""}
                        onChange={(event) => setPointNames((current) => ({ ...current, [location.id]: event.target.value }))}
                        className="h-8 text-xs"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={(pointNames[location.id] || "").trim().length < 2 || pointMutation.isPending}
                        onClick={() => pointMutation.mutate({
                          location_id: location.id,
                          name: pointNames[location.id].trim(),
                        })}
                      >
                        Add
                      </Button>
                    </div>
                  </div>
                )}
                {isManager && (
                  <div className="mt-3 space-y-2 border-t border-border pt-3">
                    <p className="text-xs font-semibold">Log an operational change</p>
                    <p className="text-[10px] text-muted-foreground">This helps compare feedback before and after the change; it does not prove causation.</p>
                    <div className="flex gap-2">
                      <Input
                        aria-label={`Operational change at ${location.name}`}
                        placeholder="e.g. Checkout process updated"
                        value={eventTitles[location.id] || ""}
                        onChange={(event) => setEventTitles((current) => ({ ...current, [location.id]: event.target.value }))}
                        className="h-8 text-xs"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={(eventTitles[location.id] || "").trim().length < 3 || eventMutation.isPending}
                        onClick={() => eventMutation.mutate({
                          location_id: location.id,
                          title: eventTitles[location.id].trim(),
                        })}
                      >
                        Log
                      </Button>
                    </div>
                    {(org?.operational_events || []).filter((event) => event.location_id === location.id).slice(0, 3).map((event) => (
                      <p key={event.id} className="text-[10px] text-muted-foreground">{event.title} · {new Date(event.event_at).toLocaleDateString()}</p>
                    ))}
                  </div>
                )}
                {isOrganizationWideManager && (
                  <div className="mt-3 border-t border-border pt-3">
                    <button
                      type="button"
                      className="text-xs font-medium text-primary"
                      onClick={() => setAssignmentLocationId((current) => current === location.id ? "" : location.id)}
                    >
                      {assignmentLocationId === location.id ? "Hide owner assignments" : "Manage department owners"}
                    </button>
                    {assignmentLocationId === location.id && (
                      <div className="mt-3 space-y-3">
                        {(org?.departments || []).map((department) => {
                          const existing = (org?.assignments || []).find(
                            (item) => item.location_id === location.id && item.department_id === department.id
                          );
                          const key = `${location.id}:${department.id}`;
                          const draft = assignmentDrafts[key] || {
                            primary_membership_id: existing?.primary_membership_id || "",
                            backup_membership_id: existing?.backup_membership_id || "",
                          };
                          const owners = (org?.members || []).filter(
                            (member) =>
                              ["department_owner", "manager", "org_admin"].includes(member.role) &&
                              (member.role !== "department_owner" || member.department_ids.includes(department.id))
                          );
                          return (
                            <div key={department.id} className="space-y-1.5 rounded-lg bg-muted/40 p-2.5">
                              <p className="text-xs font-medium">{department.name}</p>
                              <select
                                aria-label={`${department.name} primary owner`}
                                value={draft.primary_membership_id}
                                onChange={(event) => setAssignmentDrafts((current) => ({
                                  ...current,
                                  [key]: { ...draft, primary_membership_id: event.target.value },
                                }))}
                                className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs"
                              >
                                <option value="">No primary owner</option>
                                {owners.map((owner) => (
                                  <option key={owner.id} value={owner.id}>{owner.full_name || owner.user_email} · {owner.role.replaceAll("_", " ")}</option>
                                ))}
                              </select>
                              <select
                                aria-label={`${department.name} backup owner`}
                                value={draft.backup_membership_id}
                                onChange={(event) => setAssignmentDrafts((current) => ({
                                  ...current,
                                  [key]: { ...draft, backup_membership_id: event.target.value },
                                }))}
                                className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs"
                              >
                                <option value="">No backup owner</option>
                                {owners.filter((owner) => owner.id !== draft.primary_membership_id).map((owner) => (
                                  <option key={owner.id} value={owner.id}>{owner.full_name || owner.user_email} · {owner.role.replaceAll("_", " ")}</option>
                                ))}
                              </select>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={assignmentMutation.isPending}
                                onClick={() => assignmentMutation.mutate({
                                  location_id: location.id,
                                  department_id: department.id,
                                  ...draft,
                                })}
                              >
                                Save owners
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
                {isOrganizationWideManager && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        id: location.id,
                        name: location.name,
                        city: location.city || "",
                        address: location.address || "",
                        type: location.type || "store",
                        active: location.active !== false,
                        region: location.region || "",
                        cluster: location.cluster || "",
                        manager_email: location.manager_email || profile?.email || "",
                        area_manager_email: location.area_manager_email || "",
                        regional_head_email: location.regional_head_email || "",
                      })
                    }
                    className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-primary"
                  >
                    <Pencil className="h-3 w-3" /> Edit location
                  </button>
                )}
              </div>
            );
          })}
          {!org?.locations?.length && (
            <p className="rounded-xl border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground sm:col-span-2">
              No locations yet. Add your first one.
            </p>
          )}
        </div>

        {isOrganizationWideManager && (
          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="text-sm font-semibold">{form.id ? "Edit location" : "Add a location"}</h3>
            <div className="mt-3 space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Name</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">City</Label>
                <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Address</Label>
                <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="h-9 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Region</Label>
                  <Input value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} className="h-9 text-sm" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Cluster</Label>
                  <Input value={form.cluster} onChange={(e) => setForm({ ...form, cluster: e.target.value })} className="h-9 text-sm" />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Branch manager email</Label>
                <Input type="email" value={form.manager_email} onChange={(e) => setForm({ ...form, manager_email: e.target.value })} className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Area / cluster manager email</Label>
                <Input type="email" value={form.area_manager_email} onChange={(e) => setForm({ ...form, area_manager_email: e.target.value })} className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Regional head email</Label>
                <Input type="email" value={form.regional_head_email} onChange={(e) => setForm({ ...form, regional_head_email: e.target.value })} className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Type</Label>
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                  className="h-9 w-full rounded-lg border border-border bg-background px-2 text-sm"
                >
                  {["store", "branch", "campus", "office"].map((type) => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </div>
              <Button size="sm" onClick={() => mutation.mutate()} disabled={!form.name || mutation.isPending}>
                {mutation.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Plus className="mr-1.5 h-3.5 w-3.5" />}
                {form.id ? "Save changes" : "Add location"}
              </Button>
              {form.id && (
                <Button size="sm" variant="ghost" onClick={() => setForm(empty)}>
                  Cancel
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}