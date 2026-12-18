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
import { DEFAULT_THRESHOLDS, DEFAULT_WEIGHTS, domainForType, taxonomyFor } from "@/lib/taxonomy";

const ADMIN = ["org_admin"];
const MANAGERS = ["org_admin", "manager"];
const Id = z.object({ id: z.string().min(1).max(100) });
const shortCode = (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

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
    const { org, profile } = await requireOrg(db, context.user, MANAGERS);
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
    const { org, profile } = await requireOrg(db, context.user, MANAGERS);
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
    const { org, profile } = await requireOrg(db, context.user, MANAGERS);
    const location = await sr.entities.Location.get(data.location_id).catch(() => null);
    if (!location || location.organization_id !== org.id) {
      throw Object.assign(new Error("Location not found."), { status: 404 });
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
    const { org, profile } = await requireOrg(db, context.user, MANAGERS);
    const location = await sr.entities.Location.get(data.location_id).catch(() => null);
    if (!location || location.organization_id !== org.id) {
      throw Object.assign(new Error("Location not found."), { status: 404 });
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
    const { org, profile } = await requireOrg(db, context.user, MANAGERS);
    const location = await sr.entities.Location.get(data.location_id).catch(() => null);
    if (!location || location.organization_id !== org.id) {
      throw Object.assign(new Error("Location not found."), { status: 404 });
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
      role: z.enum(["org_admin", "manager", "department_owner", "submitter"]),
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
    const { org, profile } = await requireOrg(db, context.user, MANAGERS);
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
    const { org } = await requireOrg(db, context.user, MANAGERS);
    const existing = await sr.entities.KnowledgeDocument.get(data.id);
    if (existing.organization_id !== org.id) throw Object.assign(new Error("Document not found."), { status: 404 });
    await sr.entities.KnowledgeDocument.delete(data.id);
    return { ok: true };
  });
