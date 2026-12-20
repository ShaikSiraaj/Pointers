import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Building2, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import StatusBadge from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { deleteCategory, saveCategory, saveDepartment } from "@/lib/fns/admin";
import { importTaxonomy } from "@/lib/fns/imports";
import ImportCard from "@/components/imports/ImportCard";
import { usePermissions, useWorkspace } from "@/lib/WorkspaceContext";
import { SEVERITIES } from "@/lib/ui";

export const Route = createFileRoute("/_authed/departments")({
  head: () => ({ meta: [{ title: "Departments & taxonomy · POINTERS" }] }),
  component: DepartmentsPage,
});

const emptyDept = { id: "", name: "", email: "", description: "" };
const emptyCategory = {
  id: "",
  name: "",
  department_id: "",
  min_severity: "Medium",
  resolution_deadline_hours: 48,
  escalation_after_hours: 72,
  subcategories: "",
  sensitive: false,
  active: true,
};

function DepartmentsPage() {
  const { org, refresh } = useWorkspace();
  const { canManageTaxonomy } = usePermissions();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("departments");
  const [dept, setDept] = useState(emptyDept);
  const [category, setCategory] = useState(emptyCategory);

  const reload = async () => {
    await refresh();
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const deptMutation = useMutation({
    mutationFn: () => saveDepartment({ data: { id: dept.id || undefined, name: dept.name, email: dept.email, description: dept.description } }),
    onSuccess: async () => {
      toast.success(dept.id ? "Department updated" : "Department created");
      setDept(emptyDept);
      await reload();
    },
    onError: (error) => toast.error(error.message || "Could not save the department"),
  });

  const categoryMutation = useMutation({
    mutationFn: () =>
      saveCategory({
        data: {
          id: category.id || undefined,
          name: category.name,
          department_id: category.department_id,
          min_severity: category.min_severity,
          resolution_deadline_hours: Number(category.resolution_deadline_hours),
          escalation_after_hours: Number(category.escalation_after_hours),
          subcategories: category.subcategories.split(",").map((s) => s.trim()).filter(Boolean),
          sensitive: category.sensitive,
          active: category.active,
        },
      }),
    onSuccess: async () => {
      toast.success(category.id ? "Category updated" : "Category created");
      setCategory(emptyCategory);
      await reload();
    },
    onError: (error) => toast.error(error.message || "Could not save the category"),
  });

  const removeCategory = useMutation({
    mutationFn: (id) => deleteCategory({ data: { id } }),
    onSuccess: async () => {
      toast.success("Category removed");
      await reload();
    },
    onError: (error) => toast.error(error.message || "Could not delete the category"),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Departments & taxonomy"
        description="Categories decide how feedback is classified, scored and routed. Nothing here is hard-coded — add categories as your organisation grows."
      />

      <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
        {[
          { key: "departments", label: `Departments (${org?.departments?.length || 0})` },
          { key: "categories", label: `Categories (${org?.categories?.length || 0})` },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === item.key ? "bg-primary text-primary-foreground" : "text-muted-foreground"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "categories" && canManageTaxonomy && (
        <ImportCard
          title="Import issue taxonomy"
          description="Upload a CSV or Excel sheet of categories. Rows are matched by category name, so re-importing updates them instead of duplicating. Missing departments are created automatically."
          columns="category, department, subcategories, min_severity, resolution_deadline_hours, escalation_after_hours, sensitive"
          cta="Import taxonomy"
          uploadExcel
          onImport={async (payload) => {
            const summary = await importTaxonomy({ data: payload });
            await reload();
            return summary;
          }}
        />
      )}

      {tab === "departments" && (
        <div className="grid gap-4 xl:grid-cols-[1.4fr_0.6fr]">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">Department</th>
                  <th className="px-4 py-2.5 font-medium">Contact</th>
                  <th className="px-4 py-2.5 font-medium">Categories</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {(org?.departments || []).map((department) => (
                  <tr key={department.id} className="border-b border-border/70 last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-medium">{department.name}</p>
                      <p className="text-[11px] text-muted-foreground">{department.description || "—"}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{department.email || "—"}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {(org?.categories || []).filter((c) => c.department_id === department.id).length}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge kind="ticket" value={department.active === false ? "inactive" : "active"} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canManageTaxonomy && (
                        <button
                          type="button"
                          onClick={() => setDept({ id: department.id, name: department.name, email: department.email || "", description: department.description || "" })}
                          className="text-muted-foreground hover:text-primary"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {canManageTaxonomy && (
            <div className="rounded-xl border border-border bg-card p-5">
              <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold">
                <Building2 className="h-4 w-4 text-primary" /> {dept.id ? "Edit department" : "New department"}
              </h3>
              <div className="mt-3 space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs">Name</Label>
                  <Input value={dept.name} onChange={(e) => setDept({ ...dept, name: e.target.value })} className="h-9 text-sm" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Contact email</Label>
                  <Input value={dept.email} onChange={(e) => setDept({ ...dept, email: e.target.value })} className="h-9 text-sm" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Description</Label>
                  <Input value={dept.description} onChange={(e) => setDept({ ...dept, description: e.target.value })} className="h-9 text-sm" />
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => deptMutation.mutate()} disabled={!dept.name || deptMutation.isPending}>
                    {deptMutation.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Plus className="mr-1.5 h-3.5 w-3.5" />}
                    {dept.id ? "Save changes" : "Add department"}
                  </Button>
                  {dept.id && <Button size="sm" variant="ghost" onClick={() => setDept(emptyDept)}>Cancel</Button>}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "categories" && (
        <div className="grid gap-4 xl:grid-cols-[1.4fr_0.6fr]">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                    <th className="px-4 py-2.5 font-medium">Category</th>
                    <th className="px-4 py-2.5 font-medium">Owner</th>
                    <th className="px-4 py-2.5 font-medium">Min severity</th>
                    <th className="px-4 py-2.5 font-medium">SLA</th>
                    <th className="px-4 py-2.5 font-medium">Flags</th>
                    <th className="px-4 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {(org?.categories || []).map((item) => (
                    <tr key={item.id} className="border-b border-border/70 last:border-0">
                      <td className="px-4 py-3">
                        <p className="font-medium">{item.name}</p>
                        <p className="line-clamp-1 text-[11px] text-muted-foreground">{(item.subcategories || []).join(", ") || "No subcategories"}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{item.department_name || "—"}</td>
                      <td className="px-4 py-3"><StatusBadge kind="severity" value={item.min_severity} /></td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{item.resolution_deadline_hours}h</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {item.sensitive && <span className="rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300">sensitive</span>}
                          {item.active === false && <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">inactive</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canManageTaxonomy && (
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setCategory({
                                  id: item.id,
                                  name: item.name,
                                  department_id: item.department_id || "",
                                  min_severity: item.min_severity || "Medium",
                                  resolution_deadline_hours: item.resolution_deadline_hours || 48,
                                  escalation_after_hours: item.escalation_after_hours || 72,
                                  subcategories: (item.subcategories || []).join(", "),
                                  sensitive: Boolean(item.sensitive),
                                  active: item.active !== false,
                                })
                              }
                              className="text-muted-foreground hover:text-primary"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeCategory.mutate(item.id)}
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {canManageTaxonomy && (
            <div className="rounded-xl border border-border bg-card p-5">
              <h3 className="text-sm font-semibold">{category.id ? "Edit category" : "New category"}</h3>
              <div className="mt-3 space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs">Name</Label>
                  <Input value={category.name} onChange={(e) => setCategory({ ...category, name: e.target.value })} className="h-9 text-sm" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Responsible department</Label>
                  <select
                    value={category.department_id}
                    onChange={(e) => setCategory({ ...category, department_id: e.target.value })}
                    className="h-9 w-full rounded-lg border border-border bg-background px-2 text-sm"
                  >
                    <option value="">Select a department</option>
                    {(org?.departments || []).map((department) => (
                      <option key={department.id} value={department.id}>{department.name}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Min severity</Label>
                    <select
                      value={category.min_severity}
                      onChange={(e) => setCategory({ ...category, min_severity: e.target.value })}
                      className="h-9 w-full rounded-lg border border-border bg-background px-2 text-sm"
                    >
                      {SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Deadline (hours)</Label>
                    <Input
                      type="number"
                      value={category.resolution_deadline_hours}
                      onChange={(e) => setCategory({ ...category, resolution_deadline_hours: e.target.value })}
                      className="h-9 text-sm"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Subcategories (comma separated)</Label>
                  <Input
                    value={category.subcategories}
                    onChange={(e) => setCategory({ ...category, subcategories: e.target.value })}
                    className="h-9 text-sm"
                    placeholder="Billing delay, Payment failure"
                  />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                  <span className="text-xs">Sensitive — restrict visibility</span>
                  <Switch checked={category.sensitive} onCheckedChange={(checked) => setCategory({ ...category, sensitive: checked })} />
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => categoryMutation.mutate()} disabled={!category.name || !category.department_id || categoryMutation.isPending}>
                    {categoryMutation.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                    {category.id ? "Save changes" : "Add category"}
                  </Button>
                  {category.id && <Button size="sm" variant="ghost" onClick={() => setCategory(emptyCategory)}>Cancel</Button>}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}