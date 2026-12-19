import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BookOpen, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/app/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { listKnowledge } from "@/lib/fns/workspace";
import { deleteKnowledge, saveKnowledge } from "@/lib/fns/admin";
import { usePermissions, useWorkspace } from "@/lib/WorkspaceContext";
import { formatDate } from "@/lib/ui";

export const Route = createFileRoute("/_authed/knowledge")({
  head: () => ({ meta: [{ title: "Knowledge base · POINTERS" }] }),
  component: KnowledgePage,
});

const empty = { id: "", title: "", doc_type: "Policy", content: "", department_id: "", tags: "" };

function KnowledgePage() {
  const { org } = useWorkspace();
  const { isOrganizationWideManager } = usePermissions();
  const [form, setForm] = useState(empty);
  const [active, setActive] = useState(null);

  const docs = useQuery({
    queryKey: ["knowledge", org?.id],
    queryFn: () => listKnowledge(),
    enabled: Boolean(org?.id),
  });

  const save = useMutation({
    mutationFn: () =>
      saveKnowledge({
        data: {
          id: form.id || undefined,
          title: form.title,
          doc_type: form.doc_type,
          content: form.content,
          department_id: form.department_id,
          tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean),
        },
      }),
    onSuccess: () => {
      toast.success("Document saved");
      setForm(empty);
      docs.refetch();
    },
    onError: (error) => toast.error(error.message || "Could not save the document"),
  });

  const remove = useMutation({
    mutationFn: (id) => deleteKnowledge({ data: { id } }),
    onSuccess: () => {
      toast.success("Document removed");
      docs.refetch();
    },
    onError: (error) => toast.error(error.message || "Could not remove the document"),
  });

  const items = docs.data || [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Knowledge base"
        description="Policies and procedures the AI can cite when recommending an action. Without a relevant policy, recommendations are labelled general guidance."
      />

      <div className="grid gap-4 xl:grid-cols-[1.4fr_0.6fr]">
        <div className="space-y-3">
          {docs.isLoading ? (
            <div className="flex items-center justify-center rounded-xl border border-border bg-card py-16 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading documents…
            </div>
          ) : !items.length ? (
            <div className="rounded-xl border border-border bg-card">
              <EmptyState icon={BookOpen} title="No documents yet" description="Add your refund policy, grievance procedure or maintenance SOP." />
            </div>
          ) : (
            items.map((doc) => (
              <div key={doc.id} className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold">{doc.title}</h3>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{doc.doc_type}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {(org?.departments || []).find((d) => d.id === doc.department_id)?.name || "All departments"} ·{" "}
                      {formatDate(doc.created_date)}
                    </p>
                  </div>
                  {isOrganizationWideManager && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActive(doc.id);
                          setForm({
                            id: doc.id,
                            title: doc.title,
                            doc_type: doc.doc_type || "Policy",
                            content: doc.content,
                            department_id: doc.department_id || "",
                            tags: (doc.tags || []).join(", "),
                          });
                        }}
                        className="text-muted-foreground hover:text-primary"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" onClick={() => remove.mutate(doc.id)} className="text-muted-foreground hover:text-destructive">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
                <p className={`mt-2 text-xs leading-relaxed text-muted-foreground ${active === doc.id ? "" : "line-clamp-3"}`}>
                  {doc.content}
                </p>
                {doc.content.length > 240 && (
                  <button type="button" onClick={() => setActive(active === doc.id ? null : doc.id)} className="mt-1 text-[11px] font-medium text-primary">
                    {active === doc.id ? "Show less" : "Read more"}
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        {isOrganizationWideManager && (
          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="text-sm font-semibold">{form.id ? "Edit document" : "Add a document"}</h3>
            <div className="mt-3 space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Title</Label>
                <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Type</Label>
                <select value={form.doc_type} onChange={(e) => setForm({ ...form, doc_type: e.target.value })} className="h-9 w-full rounded-lg border border-border bg-background px-2 text-sm">
                  {["Policy", "Standard operating procedure", "Academic regulation", "Safety guideline", "Refund policy", "Grievance procedure", "Maintenance procedure"].map((type) => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Department</Label>
                <select value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })} className="h-9 w-full rounded-lg border border-border bg-background px-2 text-sm">
                  <option value="">All departments</option>
                  {(org?.departments || []).map((department) => (
                    <option key={department.id} value={department.id}>{department.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Content</Label>
                <Textarea rows={6} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} className="text-xs" placeholder="Write the policy or procedure exactly as it should be followed." />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Tags (comma separated)</Label>
                <Input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} className="h-9 text-sm" />
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => save.mutate()} disabled={!form.title || form.content.length < 20 || save.isPending}>
                  {save.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Plus className="mr-1.5 h-3.5 w-3.5" />}
                  {form.id ? "Save changes" : "Add document"}
                </Button>
                {form.id && <Button size="sm" variant="ghost" onClick={() => setForm(empty)}>Cancel</Button>}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}