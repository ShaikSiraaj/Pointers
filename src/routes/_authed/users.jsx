import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, KeyRound, Loader2, Mail, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import StatusBadge from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { listMembers } from "@/lib/fns/workspace";
import { importMembers, removeMember, saveMember } from "@/lib/fns/admin";
import ImportCard from "@/components/imports/ImportCard";
import { ROLE_LABELS, usePermissions, useWorkspace } from "@/lib/WorkspaceContext";
import { initials } from "@/lib/ui";

export const Route = createFileRoute("/_authed/users")({
  head: () => ({ meta: [{ title: "User management · POINTERS" }] }),
  component: UsersPage,
});

const empty = { id: "", email: "", full_name: "", role: "department_owner", department_ids: [], location_ids: [], job_title: "" };

function UsersPage() {
  const { org, profile } = useWorkspace();
  const { isAdmin, isManager } = usePermissions();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(empty);
  const [createdCredentials, setCreatedCredentials] = useState(null);

  const members = useQuery({
    queryKey: ["members", org?.id],
    queryFn: () => listMembers(),
    enabled: Boolean(org?.id) && isManager,
  });

  const save = useMutation({
    mutationFn: () =>
      saveMember({
        data: {
          id: form.id || undefined,
          email: form.email,
          full_name: form.full_name,
          role: form.role,
          department_ids: form.department_ids,
          location_ids: form.location_ids,
          job_title: form.job_title,
        },
      }),
    onSuccess: (result) => {
      toast.success(result.temporaryPassword ? "Member account created" : "Member saved");
      setCreatedCredentials(
        result.temporaryPassword
          ? {
              email: result.record.user_email,
              password: result.temporaryPassword,
              usedOrganizationDefault: result.usedOrganizationDefault,
            }
          : null
      );
      setForm(empty);
      members.refetch();
    },
    onError: (error) => toast.error(error.message || "Could not save the member"),
  });

  const remove = useMutation({
    mutationFn: (id) => removeMember({ data: { id } }),
    onSuccess: () => {
      toast.success("Member removed");
      members.refetch();
    },
    onError: (error) => toast.error(error.message || "Could not remove the member"),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="User management"
        description="Roles decide what each person can see and do. Permissions are enforced on the server, not just in this screen."
      />

      {isAdmin && (
        <ImportCard
          title="Import employees from CSV or Excel"
          description="New accounts use the organization default password or unique temporary passwords. Department owners need a matching department and branch; managers are limited to the matching branch or region."
          columns="email/work_email, full_name/employee_name, role/pointers_role, job_title/designation, departments/department_name, locations/branch_name, region, scope_type"
          cta="Import employees"
          onImport={async (payload) => {
            const summary = await importMembers({ data: payload });
            await queryClient.invalidateQueries({ queryKey: ["members", org?.id] });
            return summary;
          }}
        />
      )}

      <div className="grid gap-4 xl:grid-cols-[1.5fr_0.5fr]">
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold">
              <Users className="h-4 w-4 text-primary" /> Members ({members.data?.length || 0})
            </h3>
          </div>
          {members.isLoading ? (
            <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading members…
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-medium">Member</th>
                    <th className="px-4 py-2.5 font-medium">Role</th>
                    <th className="px-4 py-2.5 font-medium">Departments</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {(members.data || []).map((member) => (
                    <tr key={member.id} className="border-b border-border/70 last:border-0">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                            {initials(member.full_name || member.user_email)}
                          </span>
                          <div>
                            <p className="text-sm font-medium">{member.full_name || member.user_email}</p>
                            <p className="text-[11px] text-muted-foreground">{member.user_email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">{ROLE_LABELS[member.role] || member.role}</td>
                      <td className="px-4 py-3 text-[11px] text-muted-foreground">
                        {(member.department_ids || [])
                          .map((id) => (org?.departments || []).find((d) => d.id === id)?.name)
                          .filter(Boolean)
                          .join(", ") || "All"}
                      </td>
                      <td className="px-4 py-3"><StatusBadge kind="ticket" value={member.status || "active"} /></td>
                      <td className="px-4 py-3 text-right">
                        {isAdmin && member.user_email !== profile?.email && (
                          <button type="button" onClick={() => remove.mutate(member.id)} className="text-muted-foreground hover:text-destructive">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {isAdmin && (
          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold">
              <Mail className="h-4 w-4 text-primary" /> Add a member
            </h3>
            {createdCredentials && (
              <div className="mt-4 rounded-lg border border-primary/30 bg-primary/5 p-3">
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                  <KeyRound className="h-4 w-4 text-primary" /> Temporary login created
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Share these credentials with {createdCredentials.email} using a secure channel.{" "}
                  {createdCredentials.usedOrganizationDefault
                    ? "This is the shared organization default; the member should change it from Settings after signing in."
                    : "This unique temporary password is shown only once; the member can change it from Settings after signing in."}
                </p>
                <div className="mt-3 space-y-2">
                  <div className="text-xs">
                    <span className="font-medium">Email:</span> {createdCredentials.email}
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="min-w-0 flex-1 select-all break-all rounded border border-border bg-background px-2 py-1.5 text-xs">
                      {createdCredentials.password}
                    </code>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(createdCredentials.password);
                          toast.success("Temporary password copied");
                        } catch {
                          toast.error("Could not copy the password. Select and copy it manually.");
                        }
                      }}
                      aria-label="Copy temporary password"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => setCreatedCredentials(null)}
                      aria-label="Hide temporary password"
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            )}
            <div className="mt-3 space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Email</Label>
                <Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="h-9 text-sm" placeholder="name@organisation.com" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Full name</Label>
                <Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Role</Label>
                <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="h-9 w-full rounded-lg border border-border bg-background px-2 text-sm">
                  {["org_admin", "regional_manager", "store_manager", "store_staff", "manager", "department_owner", "submitter"].map((role) => (
                    <option key={role} value={role}>{ROLE_LABELS[role]}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Departments (department owners only)</Label>
                <select
                  value={form.department_ids[0] || ""}
                  onChange={(e) => setForm({ ...form, department_ids: e.target.value ? [e.target.value] : [] })}
                  className="h-9 w-full rounded-lg border border-border bg-background px-2 text-sm"
                >
                  <option value="">All departments</option>
                  {(org?.departments || []).map((department) => (
                    <option key={department.id} value={department.id}>{department.name}</option>
                  ))}
                </select>
              </div>
              <Button size="sm" onClick={() => save.mutate()} disabled={!form.email || save.isPending}>
                {save.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Plus className="mr-1.5 h-3.5 w-3.5" />}
                Add member
              </Button>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                New members use the configured organization default, or get a unique generated password if none is set.
                Existing accounts keep their current password.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}