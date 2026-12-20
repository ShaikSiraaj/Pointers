import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { getAdmin } from "@/lib/db.server";
import { logAudit, requireOrg } from "@/lib/workspace-core";
import {
  decryptOrganizationPassword,
  encryptOrganizationPassword,
  provisionMemberLogin,
} from "@/lib/member-password.server";
import { canAccessLocation, requireOrganizationWideManager } from "@/lib/access-scope";
import { MEMBER_ROLES, normalizeMemberRole } from "@/lib/member-import";
import { DEFAULT_THRESHOLDS, DEFAULT_WEIGHTS, domainForType, taxonomyFor } from "@/lib/taxonomy";

const ADMIN = ["org_admin"];
const MANAGERS = ["org_admin", "manager"];
const Id = z.object({ id: z.string().min(1).max(100) });
const shortCode = (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
const MemberImportPayload = z.object({
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(500),
  filename: z.string().max(200).optional(),
});

function normalizeMemberImportRow(row) {
  return Object.fromEntries(
    Object.entries(row || {}).map(([key, value]) => [String(key).toLowerCase().replace(/[^a-z0-9]/g, ""), value])
  );
}

function memberImportText(row, ...names) {
  for (const name of names) {
    const value = row[name.toLowerCase().replace(/[^a-z0-9]/g, "")];
    if (value !== undefined && value !== null && String(value).trim()) return String(value).trim();
  }
  return "";
}

function memberImportValues(value) {
  return String(value || "")
    .split(/[;,|]/)
    .map((item) => item.trim())
    .filter((item) => item && item.toLowerCase() !== "all");
}

function resolveMemberIds(value, valuesByName) {
  const ids = [];
  const missing = [];
  for (const valuePart of memberImportValues(value)) {
    const match = valuesByName.get(valuePart.toLowerCase());
    if (!match) missing.push(valuePart);
    else if (!ids.includes(match.id)) ids.push(match.id);
  }
  return { ids, missing };
}

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      full_name: z.string().trim().max(120).optional(),
      job_title: z.string().trim().max(120).optional(),
      phone: z.string().trim().max(40).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const patch = {};
    for (const key of ["full_name", "job_title", "phone"]) if (data[key] !== undefined && data[key] !== "") patch[key] = data[key];
    if (Object.keys(patch).length) await sr.entities.User.update(context.user.id, patch);
    return { ok: true };
  });

export const saveSettings = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      name: z.string().trim().min(1).max(160).optional(),
      city: z.string().trim().max(120).optional(),
      address: z.string().trim().max(300).optional(),
      region: z.string().trim().max(120).optional(),
      cluster: z.string().trim().max(120).optional(),
      manager_email: z.string().trim().email().or(z.literal("")).optional(),
      area_manager_email: z.string().trim().email().or(z.literal("")).optional(),
      regional_head_email: z.string().trim().email().or(z.literal("")).optional(),
      contact_email: z.string().trim().max(200).optional(),
      sla_hours: z.number().min(1).max(10000).optional(),
      retention_days: z.number().min(1).max(36500).optional(),
      priority_weights: z.record(z.string(), z.number().min(0).max(1)).optional(),
      priority_thresholds: z.record(z.string(), z.number()).optional(),
      escalation_config: z.record(z.string(), z.unknown()).optional(),
      ai_provider: z.enum(["builtin", "external"]).optional(),
      external_api_url: z.string().trim().max(500).optional(),
      default_member_password: z.string().max(128).optional(),
      clear_default_member_password: z.boolean().optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const { org, profile } = await requireOrg(db, context.user, ADMIN);
    const {
      default_member_password,
      clear_default_member_password,
      ...settings
    } = data;
    if (default_member_password && (
      default_member_password.length < 12 ||
      Buffer.byteLength(default_member_password, "utf8") > 72
    )) {
      throw Object.assign(new Error("The default member password must be at least 12 characters and no more than 72 UTF-8 bytes."), { status: 400 });
    }
    if (clear_default_member_password && default_member_password) {
      throw Object.assign(new Error("Enter a new default password or clear the current one, not both."), { status: 400 });
    }
    if (settings.priority_weights) {
      const total = Object.values(settings.priority_weights).reduce((a, b) => a + Number(b), 0);
      if (Math.abs(total - 1) > 0.011) throw Object.assign(new Error("Weights must add up to 1.00"), { status: 400 });
    }
    const patch = { ...settings };
    if (clear_default_member_password) {
      patch.default_member_password_encrypted = null;
    } else if (default_member_password) {
      patch.default_member_password_encrypted = encryptOrganizationPassword(default_member_password);
    }
    await db.asServiceRole.entities.Organization.update(org.id, patch);
    await logAudit(db, {
      orgId: org.id,
      actor: profile,
      action: "settings.updated",
      entityType: "Organization",
      entityId: org.id,
      details: `Updated: ${Object.keys(patch).join(", ")}`,
    });
    return {
      ok: true,
      has_default_member_password: clear_default_member_password
        ? false
        : Boolean(default_member_password || org.default_member_password_encrypted),
    };
  });

export const seedDemo = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { seedDemoOrganizations } = await import("@/lib/demo.server");
    return seedDemoOrganizations(context.getDb(), context.user);
  });

export const resetDemo = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    await requireOrg(context.getDb(), context.user, ADMIN);
    const { clearDemoData } = await import("@/lib/demo.server");
    const removed = await clearDemoData(context.getDb());
    return { removed };
  });

// ---- Organizations ------------------------------------------------------------------------------
export const createOrganization = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      name: z.string().trim().min(2).max(160),
      type: z.string().min(1).max(40),
      city: z.string().trim().max(120).optional(),
      address: z.string().trim().max(300).optional(),
      contact_email: z.string().trim().max(200).optional(),
      departments: z.array(z.string().max(120)).max(40).optional(),
      locations: z.array(z.object({ name: z.string().trim().max(160), city: z.string().trim().max(120).optional() })).max(100).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const sr = context.getDb().asServiceRole;
    const user = context.user;
    const domain = domainForType(data.type);
    const taxonomy = taxonomyFor(domain);
    const org = await sr.entities.Organization.create({
      name: data.name,
      domain,
      type: data.type,
      city: data.city || "",
      address: data.address || "",
      contact_email: data.contact_email || user.email,
      status: "active",
      members: [user.id],
      admin_ids: [user.id],
      priority_weights: DEFAULT_WEIGHTS,
      priority_thresholds: DEFAULT_THRESHOLDS,
      sla_hours: 48,
      retention_days: 730,
      emerging_multiplier: 1.8,
      ai_provider: "builtin",
    });
    const deptNames = data.departments?.length ? data.departments : taxonomy.departments;
    const departments = await sr.entities.Department.bulkCreate(
      deptNames.map((name, i) => ({
        organization_id: org.id,
        name,
        code: `DEP-${String(i + 1).padStart(2, "0")}`,
        description: `${name} team`,
        active: true,
      }))
    );
    const categories = taxonomy.categories.filter((c) => deptNames.includes(c.department));
    await sr.entities.IssueCategory.bulkCreate(
      (categories.length ? categories : taxonomy.categories).map((cat, index) => {
        const dept = departments.find((d) => d.name === cat.department);
        return {
          organization_id: org.id,
          domain,
          name: cat.name,
          description: `${cat.name} feedback`,
          department_id: dept?.id || "",
          department_name: dept?.name || cat.department,
          subcategories: cat.subcategories,
          min_severity: cat.min_severity,
          resolution_deadline_hours: cat.resolution_deadline_hours,
          escalation_after_hours: Math.round(cat.resolution_deadline_hours * 1.5),
          sensitive: Boolean(cat.sensitive),
          active: true,
          sort_order: index,
        };
      })
    );
    await sr.entities.FeedbackSource.bulkCreate(taxonomy.sources.map((name) => ({ organization_id: org.id, name, active: true })));
    const locations = data.locations?.length
      ? await sr.entities.Location.bulkCreate(
          data.locations.map((l) => ({
            organization_id: org.id,
            name: l.name,
            code: shortCode("LOC"),
            type: domain === "retail" ? "store" : "campus",
            city: l.city || data.city || "",
            address: [l.name, l.city].filter(Boolean).join(", "),
            active: true,
            manager_email: user.email,
          }))
        )
      : [];
    await sr.entities.Membership.create({
      organization_id: org.id,
      user_id: user.id,
      user_email: user.email,
      full_name: user.full_name || user.email,
      role: "org_admin",
      status: "active",
      job_title: "Organization Administrator",
      location_ids: locations.map((l) => l.id),
      department_ids: departments.map((d) => d.id),
    });
    const mine = await sr.entities.Membership.filter({ user_email: user.email, status: "active" });
    await sr.entities.User.update(user.id, { organization_id: org.id, organization_ids: mine.map((m) => m.organization_id) });
    return { id: org.id, name: org.name, domain };
  });

export const switchOrganization = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ organizationId: z.string().min(1).max(100) }))
  .handler(async ({ data, context }) => {
    const sr = context.getDb().asServiceRole;
    const rows = await sr.entities.Membership.filter({ user_email: context.user.email, organization_id: data.organizationId, status: "active" });
    if (!rows.length) throw Object.assign(new Error("You are not a member of that organization."), { status: 403 });
    await sr.entities.User.update(context.user.id, { organization_id: data.organizationId });
    return { ok: true };
  });

// ---- Locations / departments / categories -------------------------------------------------------
export const saveLocation = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      name: z.string().trim().min(2).max(160),
      city: z.string().trim().max(120).optional(),
      address: z.string().trim().max(300).optional(),
      type: z.enum(["store", "branch", "campus", "office"]).optional(),
      active: z.boolean().optional(),
      region: z.string().trim().max(120).optional(),
      cluster: z.string().trim().max(120).optional(),
      manager_email: z.string().trim().email().or(z.literal("")).optional(),
      area_manager_email: z.string().trim().email().or(z.literal("")).optional(),
      regional_head_email: z.string().trim().email().or(z.literal("")).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, profile, membership } = await requireOrg(db, context.user, MANAGERS);
    requireOrganizationWideManager(membership);
    const { id, ...fields } = data;
    fields.manager_email = String(fields.manager_email || "").trim() || profile.email;
    let record;
    if (id) {
      const existing = await sr.entities.Location.get(id);
      if (existing.organization_id !== org.id) throw Object.assign(new Error("Location not found."), { status: 404 });
      record = await sr.entities.Location.update(id, fields);
    } else {
      record = await sr.entities.Location.create({ ...fields, organization_id: org.id, code: shortCode("LOC"), active: fields.active ?? true, type: fields.type || "store" });
    }
    await logAudit(db, { orgId: org.id, actor: profile, action: id ? "location.updated" : "location.created", entityType: "Location", entityId: record.id, details: record.name });
    return record;
  });

export const saveLocationDepartmentAssignment = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      location_id: z.string().min(1).max(100),
      department_id: z.string().min(1).max(100),
      primary_membership_id: z.string().max(100).optional(),
      backup_membership_id: z.string().max(100).optional(),
      active: z.boolean().optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, profile, membership } = await requireOrg(db, context.user, MANAGERS);
    requireOrganizationWideManager(membership);
    const [location, department] = await Promise.all([
      sr.entities.Location.get(data.location_id).catch(() => null),
      sr.entities.Department.get(data.department_id).catch(() => null),
    ]);
    if (location?.organization_id !== org.id || department?.organization_id !== org.id) {
      throw Object.assign(new Error("Choose a location and department in this organization."), { status: 400 });
    }

    const ownerIds = [data.primary_membership_id, data.backup_membership_id].filter(Boolean);
    if (new Set(ownerIds).size !== ownerIds.length) {
      throw Object.assign(new Error("Primary and backup owners must be different."), { status: 400 });
    }
    const owners = await Promise.all(
      ownerIds.map((id) => sr.entities.Membership.get(id).catch(() => null))
    );
    if (owners.some((owner) =>
      !owner ||
      owner.organization_id !== org.id ||
      owner.status !== "active" ||
      !["department_owner", "manager", "org_admin"].includes(owner.role) ||
      (owner.role === "department_owner" && !(owner.department_ids || []).includes(data.department_id))
    )) {
      throw Object.assign(new Error("Each owner must be an active organization member assigned to this department."), { status: 400 });
    }

    const existing = await sr.entities.LocationDepartmentAssignment.filter({
      organization_id: org.id,
      location_id: data.location_id,
      department_id: data.department_id,
    }, { limit: 1 });
    const fields = {
      organization_id: org.id,
      location_id: data.location_id,
      department_id: data.department_id,
      primary_membership_id: data.primary_membership_id || null,
      backup_membership_id: data.backup_membership_id || null,
      active: data.active !== false,
    };
    const record = existing[0]
      ? await sr.entities.LocationDepartmentAssignment.update(existing[0].id, fields)
      : await sr.entities.LocationDepartmentAssignment.create(fields);
    await logAudit(db, {
      orgId: org.id,
      actor: profile,
      action: "location_department_assignment.saved",
      entityType: "LocationDepartmentAssignment",
      entityId: record.id,
      details: `${location.name} · ${department.name}`,
    });
    return record;
  });

export const saveFeedbackPoint = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({
    id: z.string().max(100).optional(),
    location_id: z.string().min(1).max(100),
    name: z.string().trim().min(2).max(120),
    active: z.boolean().optional(),
  }))
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, profile, membership } = await requireOrg(db, context.user, MANAGERS);
    const location = await sr.entities.Location.get(data.location_id).catch(() => null);
    if (!location || location.organization_id !== org.id) {
      throw Object.assign(new Error("Location not found."), { status: 404 });
    }
    if (!canAccessLocation(membership, location.id)) {
      throw Object.assign(new Error("This location is outside your assigned scope."), { status: 403 });
    }
    const fields = { name: data.name, active: data.active !== false };
    let point;
    if (data.id) {
      const existing = await sr.entities.FeedbackPoint.get(data.id).catch(() => null);
      if (!existing || existing.organization_id !== org.id || existing.location_id !== location.id) {
        throw Object.assign(new Error("Feedback point not found."), { status: 404 });
      }
      point = await sr.entities.FeedbackPoint.update(data.id, fields);
    } else {
      point = await sr.entities.FeedbackPoint.create({
        ...fields,
        organization_id: org.id,
        location_id: location.id,
      });
    }
    await logAudit(db, {
      orgId: org.id,
      actor: profile,
      action: data.id ? "feedback_point.updated" : "feedback_point.created",
      entityType: "FeedbackPoint",
      entityId: point.id,
      details: `${location.name} · ${point.name}`,
    });
    return point;
  });

export const saveOperationalEvent = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({
    location_id: z.string().min(1).max(100),
    title: z.string().trim().min(3).max(160),
    details: z.string().trim().max(1000).optional(),
    event_at: z.string().datetime().optional(),
  }))
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, profile, membership } = await requireOrg(db, context.user, MANAGERS);
    const location = await sr.entities.Location.get(data.location_id).catch(() => null);
    if (!location || location.organization_id !== org.id) {
      throw Object.assign(new Error("Location not found."), { status: 404 });
    }
    if (!canAccessLocation(membership, location.id)) {
      throw Object.assign(new Error("This location is outside your assigned scope."), { status: 403 });
    }
    const event = await sr.entities.OperationalEvent.create({
      organization_id: org.id,
      location_id: location.id,
      title: data.title,
      details: data.details || "",
      event_at: data.event_at || new Date().toISOString(),
      created_by_email: profile.email,
    });
    await logAudit(db, {
      orgId: org.id,
      actor: profile,
      action: "operational_event.created",
      entityType: "OperationalEvent",
      entityId: event.id,
      details: `${location.name} · ${event.title}`,
    });
    return event;
  });

export const saveLocationDailyMetric = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({
    location_id: z.string().min(1).max(100),
    metric_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    transaction_count: z.number().int().min(0).max(1000000000),
  }))
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, profile, membership } = await requireOrg(db, context.user, MANAGERS);
    const location = await sr.entities.Location.get(data.location_id).catch(() => null);
    if (!location || location.organization_id !== org.id) {
      throw Object.assign(new Error("Location not found."), { status: 404 });
    }
    if (!canAccessLocation(membership, location.id)) {
      throw Object.assign(new Error("This location is outside your assigned scope."), { status: 403 });
    }
    const validDate = new Date(`${data.metric_date}T00:00:00.000Z`);
    if (!Number.isFinite(validDate.getTime()) || validDate.toISOString().slice(0, 10) !== data.metric_date) {
      throw Object.assign(new Error("Enter a valid calendar date."), { status: 400 });
    }
    if (data.metric_date > new Date().toISOString().slice(0, 10)) {
      throw Object.assign(new Error("Transaction counts cannot be recorded for a future date."), { status: 400 });
    }
    const existing = await sr.entities.LocationDailyMetric.filter({
      organization_id: org.id,
      location_id: data.location_id,
      metric_date: data.metric_date,
    }, { limit: 1 });
    const fields = {
      organization_id: org.id,
      location_id: data.location_id,
      metric_date: data.metric_date,
      transaction_count: data.transaction_count,
      source: "manual",
      created_by_email: profile.email,
    };
    const metric = existing[0]
      ? await sr.entities.LocationDailyMetric.update(existing[0].id, fields)
      : await sr.entities.LocationDailyMetric.create(fields);
    await logAudit(db, {
      orgId: org.id,
      actor: profile,
      action: "location_daily_metric.saved",
      entityType: "LocationDailyMetric",
      entityId: metric.id,
      details: `${location.name} · ${data.metric_date} · ${data.transaction_count} transactions`,
    });
    return metric;
  });

export const saveDepartment = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      name: z.string().trim().min(2).max(160),
      email: z.string().trim().max(200).optional(),
      description: z.string().trim().max(500).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, profile } = await requireOrg(db, context.user, ADMIN);
    const { id, ...fields } = data;
    let record;
    if (id) {
      const existing = await sr.entities.Department.get(id);
      if (existing.organization_id !== org.id) throw Object.assign(new Error("Department not found."), { status: 404 });
      record = await sr.entities.Department.update(id, fields);
      if (fields.name && fields.name !== existing.name) {
        await sr.entities.IssueCategory.updateMany({ organization_id: org.id, department_id: id }, { $set: { department_name: fields.name } });
      }
    } else {
      const count = (await sr.entities.Department.filter({ organization_id: org.id })).length;
      record = await sr.entities.Department.create({ ...fields, organization_id: org.id, code: `DEP-${String(count + 1).padStart(2, "0")}`, active: true });
    }
    await logAudit(db, { orgId: org.id, actor: profile, action: id ? "department.updated" : "department.created", entityType: "Department", entityId: record.id, details: record.name });
    return record;
  });

export const saveCategory = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      name: z.string().trim().min(2).max(160),
      department_id: z.string().max(100).optional(),
      min_severity: z.enum(["Low", "Medium", "High", "Critical"]).optional(),
      resolution_deadline_hours: z.number().min(0).max(100000).optional(),
      escalation_after_hours: z.number().min(0).max(100000).optional(),
      subcategories: z.array(z.string().max(120)).max(50).optional(),
      sensitive: z.boolean().optional(),
      active: z.boolean().optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, profile } = await requireOrg(db, context.user, ADMIN);
    const { id, ...fields } = data;
    if (fields.department_id) {
      const dept = await sr.entities.Department.get(fields.department_id).catch(() => null);
      if (!dept || dept.organization_id !== org.id) throw Object.assign(new Error("Choose a department from this organization."), { status: 400 });
      fields.department_name = dept.name;
    }
    let record;
    if (id) {
      const existing = await sr.entities.IssueCategory.get(id);
      if (existing.organization_id !== org.id) throw Object.assign(new Error("Category not found."), { status: 404 });
      record = await sr.entities.IssueCategory.update(id, fields);
    } else {
      const count = (await sr.entities.IssueCategory.filter({ organization_id: org.id })).length;
      record = await sr.entities.IssueCategory.create({ domain: org.domain, active: true, ...fields, organization_id: org.id, sort_order: count });
    }
    await logAudit(db, { orgId: org.id, actor: profile, action: id ? "category.updated" : "category.created", entityType: "IssueCategory", entityId: record.id, details: record.name });
    return record;
  });

export const deleteCategory = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(Id)
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, profile } = await requireOrg(db, context.user, ADMIN);
    const existing = await sr.entities.IssueCategory.get(data.id);
    if (existing.organization_id !== org.id) throw Object.assign(new Error("Category not found."), { status: 404 });
    await sr.entities.IssueCategory.delete(data.id);
    await logAudit(db, { orgId: org.id, actor: profile, action: "category.deleted", entityType: "IssueCategory", entityId: data.id, details: existing.name });
    return { ok: true };
  });

// ---- Members ------------------------------------------------------------------------------------
export const saveMember = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      email: z.string().trim().email().max(200),
      full_name: z.string().trim().max(160).optional(),
      role: z.enum(["org_admin", "manager", "store_manager", "store_staff", "regional_manager", "department_owner", "submitter"]),
      department_ids: z.array(z.string()).max(100).optional(),
      location_ids: z.array(z.string()).max(200).optional(),
      job_title: z.string().trim().max(120).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, profile } = await requireOrg(db, context.user, ADMIN);
    const email = data.email.toLowerCase();
    const { id, ...fields } = data;
    fields.email = undefined;
    if (id) {
      const existing = await sr.entities.Membership.get(id);
      if (existing.organization_id !== org.id) throw Object.assign(new Error("Member not found."), { status: 404 });
      const record = await sr.entities.Membership.update(id, { ...fields, user_email: email });
      await logAudit(db, { orgId: org.id, actor: profile, action: "member.updated", entityType: "Membership", entityId: id, details: email });
      return { invited: false, record };
    }
    const dupes = await sr.entities.Membership.filter({ organization_id: org.id, user_email: email });
    if (dupes.length) throw Object.assign(new Error("That person is already a member."), { status: 409 });
    const known = await sr.entities.User.filter({ email });
    const { record, temporaryPassword, usedOrganizationDefault } = await provisionMemberLogin({
      authAdmin: getAdmin().auth.admin,
      email,
      fullName: data.full_name || email,
      existingUser: known[0],
      defaultPassword: org.default_member_password_encrypted
        ? decryptOrganizationPassword(org.default_member_password_encrypted)
        : undefined,
      createMembership: ({ userId, status }) =>
        sr.entities.Membership.create({
          ...fields,
          organization_id: org.id,
          user_email: email,
          user_id: userId,
          full_name: data.full_name || email,
          status,
        }),
    });
    await logAudit(db, { orgId: org.id, actor: profile, action: "member.created", entityType: "Membership", entityId: record.id, details: email });
    return { invited: false, temporaryPassword, usedOrganizationDefault, record };
  });

export const importMembers = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(MemberImportPayload)
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, profile } = await requireOrg(db, context.user, ADMIN);
    const departments = await sr.entities.Department.filter({ organization_id: org.id }, { limit: 500 });
    const locations = await sr.entities.Location.filter({ organization_id: org.id }, { limit: 500 });
    const assignments = await sr.entities.LocationDepartmentAssignment.filter(
      { organization_id: org.id },
      { limit: 1000 }
    );
    const departmentByName = new Map();
    const locationByName = new Map();
    const assignmentByScope = new Map(
      assignments.map((assignment) => [`${assignment.location_id}:${assignment.department_id}`, assignment])
    );
    for (const department of departments) {
      departmentByName.set(String(department.name).toLowerCase(), department);
      departmentByName.set(String(department.id).toLowerCase(), department);
    }
    for (const location of locations) {
      locationByName.set(String(location.name).toLowerCase(), location);
      locationByName.set(String(location.id).toLowerCase(), location);
      if (location.code) locationByName.set(String(location.code).toLowerCase(), location);
    }

    const candidates = [];
    const errors = [];
    const seenEmails = new Set();
    for (let index = 0; index < data.rows.length; index += 1) {
      const rowNumber = index + 2;
      const row = normalizeMemberImportRow(data.rows[index]);
      const email = memberImportText(row, "email", "user_email", "employee_email", "work_email").toLowerCase();
      if (!z.string().trim().email().max(200).safeParse(email).success) {
        errors.push({ row: rowNumber, message: "A valid email address of at most 200 characters is required." });
        continue;
      }
      if (seenEmails.has(email)) {
        errors.push({ row: rowNumber, message: "This email appears more than once in the file." });
        continue;
      }
      seenEmails.add(email);

      const { roleValue, role } = normalizeMemberRole(
        memberImportText(row, "pointers_role", "role", "member_role")
      );
      if (!MEMBER_ROLES.includes(role)) {
        errors.push({ row: rowNumber, message: `Unsupported role "${roleValue}".` });
        continue;
      }

      const scopeType = memberImportText(row, "scope_type", "scope").toLowerCase().replace(/[\s-]+/g, "_");
      const departmentResult = resolveMemberIds(
        memberImportText(row, "departments", "department_name", "department", "department_id", "department_ids"),
        departmentByName
      );
      let locationResult;
      if (role === "manager" && scopeType === "region") {
        const region = memberImportText(row, "region");
        const regionLocations = locations.filter((location) =>
          String(location.region || "").trim().toLowerCase() === region.toLowerCase()
        );
        locationResult = { ids: regionLocations.map((location) => location.id), missing: regionLocations.length ? [] : [region] };
      } else {
        locationResult = resolveMemberIds(
          memberImportText(row, "locations", "branch_name", "location", "branch", "location_id", "branch_id", "location_ids", "branches"),
          locationByName
        );
      }
      const missingAssignments = [
        ...departmentResult.missing.map((name) => `department "${name}"`),
        ...locationResult.missing.map((name) => `location "${name}"`),
      ];
      if (missingAssignments.length) {
        errors.push({ row: rowNumber, message: `Unknown ${missingAssignments.join(", ")}.` });
        continue;
      }

      const fullName = memberImportText(row, "full_name", "fullname", "employee_name", "name") || email;
      const jobTitle = memberImportText(row, "job_title", "jobtitle", "designation", "title", "position");
      if (fullName.length > 160 || jobTitle.length > 120 || departmentResult.ids.length > 100 || locationResult.ids.length > 200) {
        errors.push({ row: rowNumber, message: "Name, job title, or assignment count exceeds the supported limit." });
        continue;
      }
      if (role === "department_owner" && !departmentResult.ids.length) {
        errors.push({ row: rowNumber, message: "Department owners must be assigned to at least one department." });
        continue;
      }
      if (role === "manager" && !locationResult.ids.length) {
        errors.push({ row: rowNumber, message: "Managers must be assigned to a branch or region; no locations were matched." });
        continue;
      }

      candidates.push({
        row: rowNumber,
        email,
        fullName,
        role,
        jobTitle,
        departmentIds: departmentResult.ids,
        locationIds: locationResult.ids,
      });
    }

    const candidateEmails = candidates.map((candidate) => candidate.email);
    const [existingMemberships, knownUsers] = candidateEmails.length
      ? await Promise.all([
          sr.entities.Membership.filter({
            organization_id: org.id,
            user_email: { $in: candidateEmails },
          }, { limit: candidateEmails.length }),
          sr.entities.User.filter({ email: { $in: candidateEmails } }, { limit: candidateEmails.length }),
        ])
      : [[], []];
    const existingMembershipEmails = new Set(existingMemberships.map((member) => String(member.user_email).toLowerCase()));
    const usersByEmail = new Map(knownUsers.map((user) => [String(user.email).toLowerCase(), user]));
    const ready = candidates.filter((candidate) => {
      if (!existingMembershipEmails.has(candidate.email)) return true;
      errors.push({ row: candidate.row, message: "This person is already a member of the organization." });
      return false;
    });

    const needsNewAccounts = ready.some((candidate) => !usersByEmail.has(candidate.email));
    const defaultPassword = needsNewAccounts && org.default_member_password_encrypted
      ? decryptOrganizationPassword(org.default_member_password_encrypted)
      : undefined;
    const outcomes = new Array(ready.length);
    let cursor = 0;
    const workerCount = Math.min(5, ready.length);
    await Promise.all(Array.from({ length: workerCount }, async () => {
      while (cursor < ready.length) {
        const index = cursor;
        cursor += 1;
        const candidate = ready[index];
        try {
          const result = await provisionMemberLogin({
            authAdmin: getAdmin().auth.admin,
            email: candidate.email,
            fullName: candidate.fullName,
            existingUser: usersByEmail.get(candidate.email),
            defaultPassword,
            createMembership: ({ userId, status }) =>
              sr.entities.Membership.create({
                organization_id: org.id,
                user_email: candidate.email,
                user_id: userId,
                full_name: candidate.fullName,
                role: candidate.role,
                department_ids: candidate.departmentIds,
                location_ids: candidate.locationIds,
                job_title: candidate.jobTitle,
                status,
              }),
          });
          outcomes[index] = { candidate, result };
        } catch (error) {
          outcomes[index] = { candidate, error };
        }
      }
    }));

    let created = 0;
    let assignmentsCreated = 0;
    let linked = 0;
    const credentials = [];
    for (const outcome of outcomes) {
      if (outcome.error) {
        errors.push({
          row: outcome.candidate.row,
          message: outcome.error.message || "Could not create this member.",
        });
        continue;
      }
      created += 1;
      if (outcome.result.temporaryPassword) {
        credentials.push({
          email: outcome.candidate.email,
          password: outcome.result.temporaryPassword,
          usedOrganizationDefault: Boolean(outcome.result.usedOrganizationDefault),
        });
      } else {
        linked += 1;
      }
      if (outcome.candidate.role !== "department_owner") continue;
      const membershipId = outcome.result.record.id;
      for (const locationId of outcome.candidate.locationIds) {
        for (const departmentId of outcome.candidate.departmentIds) {
          const scopeKey = `${locationId}:${departmentId}`;
          const existing = assignmentByScope.get(scopeKey);
          if (!existing) {
            try {
              const assignment = await sr.entities.LocationDepartmentAssignment.create({
                organization_id: org.id,
                location_id: locationId,
                department_id: departmentId,
                primary_membership_id: membershipId,
                backup_membership_id: null,
                active: true,
              });
              assignmentByScope.set(scopeKey, assignment);
              assignmentsCreated += 1;
            } catch (error) {
              console.error("Failed to create an imported department owner assignment.", error);
              errors.push({
                row: outcome.candidate.row,
                message: "Member account was created, but the branch and department owner assignment could not be saved.",
              });
            }
            continue;
          }
          if (
            existing.primary_membership_id === membershipId ||
            existing.backup_membership_id === membershipId
          ) {
            continue;
          }
          if (existing.active === false) {
            errors.push({
              row: outcome.candidate.row,
              message: "Member account was created, but the branch and department owner assignment is inactive.",
            });
            continue;
          }
          if (!existing.primary_membership_id || !existing.backup_membership_id) {
            const patch = !existing.primary_membership_id
              ? { primary_membership_id: membershipId }
              : { backup_membership_id: membershipId };
            try {
              const assignment = await sr.entities.LocationDepartmentAssignment.update(existing.id, patch);
              assignmentByScope.set(scopeKey, assignment);
              assignmentsCreated += 1;
            } catch (error) {
              console.error("Failed to save an imported department owner assignment.", error);
              errors.push({
                row: outcome.candidate.row,
                message: "Member account was created, but the branch and department owner assignment could not be saved.",
              });
            }
            continue;
          }
          errors.push({
            row: outcome.candidate.row,
            message: "Member account was created, but this branch and department already have two assigned owners.",
          });
        }
      }
    }

    if (created) {
      await logAudit(db, {
        orgId: org.id,
        actor: profile,
        action: "members.imported",
        entityType: "Membership",
        entityId: org.id,
        details: `${created} created · ${linked} existing accounts linked · ${assignmentsCreated} owner assignments · ${errors.length} skipped · ${data.filename || "upload"}`,
      });
    }

    return {
      created,
      linked,
      assignments: assignmentsCreated,
      skipped: errors.length,
      errors: errors.slice(0, 6),
      credentials,
    };
  });

export const removeMember = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(Id)
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, profile } = await requireOrg(db, context.user, ADMIN);
    const existing = await sr.entities.Membership.get(data.id);
    if (existing.organization_id !== org.id) throw Object.assign(new Error("Member not found."), { status: 404 });
    if (existing.user_email === context.user.email) throw Object.assign(new Error("You cannot remove yourself."), { status: 400 });
    await sr.entities.Membership.delete(data.id);
    await logAudit(db, { orgId: org.id, actor: profile, action: "member.removed", entityType: "Membership", entityId: data.id, details: existing.user_email });
    return { ok: true };
  });

// ---- Knowledge base -----------------------------------------------------------------------------
export const saveKnowledge = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      title: z.string().trim().min(2).max(200),
      doc_type: z.string().trim().max(60).optional(),
      content: z.string().max(50000).optional(),
      department_id: z.string().max(100).optional(),
      tags: z.array(z.string().max(60)).max(30).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, profile, membership } = await requireOrg(db, context.user, MANAGERS);
    requireOrganizationWideManager(membership);
    const { id, ...fields } = data;
    if (id) {
      const existing = await sr.entities.KnowledgeDocument.get(id);
      if (existing.organization_id !== org.id) throw Object.assign(new Error("Document not found."), { status: 404 });
      return sr.entities.KnowledgeDocument.update(id, fields);
    }
    return sr.entities.KnowledgeDocument.create({ ...fields, organization_id: org.id, active: true, created_by_name: profile.full_name });
  });

export const deleteKnowledge = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(Id)
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, membership } = await requireOrg(db, context.user, MANAGERS);
    requireOrganizationWideManager(membership);
    const existing = await sr.entities.KnowledgeDocument.get(data.id);
    if (existing.organization_id !== org.id) throw Object.assign(new Error("Document not found."), { status: 404 });
    await sr.entities.KnowledgeDocument.delete(data.id);
    return { ok: true };
  });
