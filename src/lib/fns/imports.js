import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { logAudit, makeReference, requireOrg } from "@/lib/workspace-core";
import { canAccessLocation, requireOrganizationWideManager } from "@/lib/access-scope";

const ADMIN = ["org_admin"];
const MANAGERS = ["org_admin", "manager"];
const MAX_ROWS = 500;

const Payload = z.object({
  rows: z.array(z.record(z.string(), z.unknown())).max(MAX_ROWS).optional(),
  file_uri: z.string().max(600).optional(),
  filename: z.string().max(200).optional(),
});

const normKey = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");

function normalize(row) {
  const out = {};
  Object.entries(row || {}).forEach(([key, value]) => {
    out[normKey(key)] = value;
  });
  return out;
}

function text(row, ...names) {
  for (const name of names) {
    const value = row[normKey(name)];
    if (value !== undefined && value !== null && String(value).trim() !== "") return String(value).trim();
  }
  return "";
}

function number(row, ...names) {
  const raw = text(row, ...names);
  if (!raw) return null;
  const parsed = Number(raw.replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function flag(row, ...names) {
  const raw = text(row, ...names).toLowerCase();
  return ["true", "yes", "y", "1", "active", "sensitive", "anonymous"].includes(raw);
}

function listOfValues(raw) {
  return String(raw || "")
    .split(/[;|,]/)
    .map((value) => value.trim())
    .filter(Boolean);
}

function severityOf(raw) {
  const value = String(raw || "").toLowerCase();
  if (value.startsWith("crit")) return "Critical";
  if (value.startsWith("high")) return "High";
  if (value.startsWith("low")) return "Low";
  return "Medium";
}

function dateOf(raw) {
  if (!raw) return new Date().toISOString();
  const direct = new Date(raw);
  if (!Number.isNaN(direct.getTime())) return direct.toISOString();
  const match = String(raw).match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (match) {
    const year = match[3].length === 2 ? `20${match[3]}` : match[3];
    const parsed = new Date(`${year}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return new Date().toISOString();
}

function rowsOf(result) {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.items)) return result.items;
  return [];
}

const TAXONOMY_SCHEMA = {
  type: "object",
  properties: {
    rows: {
      type: "array",
      items: {
        type: "object",
        properties: {
          category: { type: "string" },
          department: { type: "string" },
          subcategories: { type: "string" },
          min_severity: { type: "string" },
          resolution_deadline_hours: { type: "number" },
          escalation_after_hours: { type: "number" },
          sensitive: { type: "boolean" },
          description: { type: "string" },
        },
      },
    },
  },
  required: ["rows"],
};

const LOCATION_SCHEMA = {
  type: "object",
  properties: {
    rows: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          code: { type: "string" },
          city: { type: "string" },
          address: { type: "string" },
          type: { type: "string" },
          region: { type: "string" },
          cluster: { type: "string" },
          manager_email: { type: "string" },
          area_manager_email: { type: "string" },
          regional_head_email: { type: "string" },
          active: { type: "boolean" },
        },
      },
    },
  },
  required: ["rows"],
};

const FEEDBACK_SCHEMA = {
  type: "object",
  properties: {
    rows: {
      type: "array",
      items: {
        type: "object",
        properties: {
          text: { type: "string" },
          rating: { type: "number" },
          category: { type: "string" },
          department: { type: "string" },
          location: { type: "string" },
          source: { type: "string" },
          language: { type: "string" },
          submitted_at: { type: "string" },
          name: { type: "string" },
          email: { type: "string" },
          phone: { type: "string" },
          anonymous: { type: "boolean" },
        },
      },
    },
  },
  required: ["rows"],
};

async function readRows(db, data, schema) {
  if (Array.isArray(data.rows) && data.rows.length) return data.rows;
  if (!data.file_uri) {
    throw Object.assign(new Error("Choose a CSV or Excel file first."), { status: 400 });
  }
  const result = await db.asServiceRole.integrations.Core.ExtractDataFromUploadedFile({
    file_url: data.file_uri,
    json_schema: schema,
  });
  if (result?.status !== "success") {
    throw Object.assign(new Error(result?.details || "The file could not be read."), { status: 400 });
  }
  const output = result.output;
  const rows = Array.isArray(output) ? output : rowsOf(output?.rows);
  if (!rows.length) throw Object.assign(new Error("No data rows were found in that file."), { status: 400 });
  return rows;
}

export const importTaxonomy = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(Payload)
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, profile } = await requireOrg(db, context.user, ADMIN);
    const rows = (await readRows(db, data, TAXONOMY_SCHEMA)).map(normalize);
    if (rows.length > MAX_ROWS) {
      throw Object.assign(new Error(`Import at most ${MAX_ROWS} categories at a time.`), { status: 400 });
    }

    const [departmentsRaw, categoriesRaw] = await Promise.all([
      sr.entities.Department.filter({ organization_id: org.id }, { limit: 200 }),
      sr.entities.IssueCategory.filter({ organization_id: org.id }, { limit: 300 }),
    ]);
    const departments = rowsOf(departmentsRaw);
    const categories = rowsOf(categoriesRaw);
    const deptByName = new Map(departments.map((row) => [String(row.name).toLowerCase(), row]));
    const catByName = new Map(categories.map((row) => [String(row.name).toLowerCase(), row]));
    let sortOrder = categories.length;

    const errors = [];
    let created = 0;
    let updated = 0;
    let departmentsCreated = 0;

    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      const name = text(row, "category", "issuecategory", "taxonomy", "name");
      if (name.length < 2) {
        errors.push({ row: index + 2, message: "Category name is required" });
        continue;
      }

      const departmentName = text(row, "department", "owner", "team", "responsible");
      let department = departmentName ? deptByName.get(departmentName.toLowerCase()) : null;
      if (departmentName && !department) {
        department = await sr.entities.Department.create({
          organization_id: org.id,
          name: departmentName,
          code: `DEPT-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
          description: `${departmentName} team`,
          email: "",
          active: true,
        });
        deptByName.set(departmentName.toLowerCase(), department);
        departmentsCreated += 1;
      }

      const hours = Math.min(
        720,
        Math.max(1, Math.round(number(row, "resolutiondeadlinehours", "deadlinehours", "sla", "slahours", "deadline") || 48))
      );
      const escalation = Math.min(
        1000,
        Math.max(1, Math.round(number(row, "escalationafterhours", "escalationhours", "escalateafter") || hours * 1.5))
      );

      const payload = {
        organization_id: org.id,
        domain: org.domain,
        name,
        description: text(row, "description", "notes") || name,
        department_id: department?.id || "",
        department_name: department?.name || departmentName,
        subcategories: listOfValues(text(row, "subcategories", "subcategory", "tags")),
        min_severity: severityOf(text(row, "minseverity", "severity")),
        resolution_deadline_hours: hours,
        escalation_after_hours: escalation,
        sensitive: flag(row, "sensitive", "confidential"),
        active: true,
      };

      try {
        const existing = catByName.get(name.toLowerCase());
        if (existing) {
          await sr.entities.IssueCategory.update(existing.id, payload);
          catByName.set(name.toLowerCase(), { ...existing, ...payload });
          updated += 1;
        } else {
          const record = await sr.entities.IssueCategory.create({ ...payload, sort_order: sortOrder });
          sortOrder += 1;
          catByName.set(name.toLowerCase(), record);
          created += 1;
        }
      } catch (error) {
        errors.push({ row: index + 2, message: error?.message || "Could not save the category" });
      }
    }

    await sr.entities.Organization.update(org.id, {
      taxonomy_file_uri: data.file_uri || "",
      taxonomy_file_name: data.filename || "",
      taxonomy_imported_at: new Date().toISOString(),
    }).catch(() => null);

    await logAudit(db, {
      orgId: org.id,
      actor: { email: context.user.email, full_name: profile.full_name },
      action: "taxonomy.imported",
      entityType: "IssueCategory",
      entityId: org.id,
      details: `${created} created · ${updated} updated · ${data.filename || "upload"}`,
    });

    return { created, updated, skipped: errors.length, departments: departmentsCreated, errors: errors.slice(0, 6) };
  });

export const importLocations = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(Payload)
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, profile, membership } = await requireOrg(db, context.user, MANAGERS);
    requireOrganizationWideManager(membership);
    const rows = (await readRows(db, data, LOCATION_SCHEMA)).map(normalize);
    if (rows.length > MAX_ROWS) {
      throw Object.assign(new Error(`Import at most ${MAX_ROWS} branches at a time.`), { status: 400 });
    }

    const existing = rowsOf(await sr.entities.Location.filter({ organization_id: org.id }, { limit: 500 }));
    const byCode = new Map(existing.filter((row) => row.code).map((row) => [String(row.code).toLowerCase(), row]));
    const byName = new Map(existing.map((row) => [String(row.name).toLowerCase(), row]));
    const defaultType = org.domain === "retail" ? "store" : "campus";
    const typeOf = (raw) => {
      const value = String(raw || "").toLowerCase();
      return ["store", "branch", "campus", "office"].find((type) => value.startsWith(type)) || defaultType;
    };

    const errors = [];
    let created = 0;
    let updated = 0;

    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      const name = text(row, "name", "branchname", "branch", "store", "campus", "location");
      if (name.length < 2) {
        errors.push({ row: index + 2, message: "Branch name is required" });
        continue;
      }
      const code = text(row, "code", "branchcode", "storecode", "locationcode");
      const rawActive = text(row, "active", "status", "enabled").toLowerCase();
      const active = rawActive ? !["false", "no", "0", "inactive", "disabled"].includes(rawActive) : true;

      const payload = {
        organization_id: org.id,
        name,
        city: text(row, "city", "town"),
        address: text(row, "address", "street", "locationaddress"),
        type: typeOf(text(row, "type", "locationtype")),
        region: text(row, "region", "regionname"),
        cluster: text(row, "cluster", "clustername"),
        manager_email: text(row, "manageremail", "manager", "branchmanager") || profile.email,
        area_manager_email: text(row, "areamanageremail", "areamanager"),
        regional_head_email: text(row, "regionalheademail", "regionalhead", "operationsdirector"),
        active,
      };

      const match = (code && byCode.get(code.toLowerCase())) || byName.get(name.toLowerCase());
      try {
        if (match) {
          await sr.entities.Location.update(match.id, payload);
          updated += 1;
        } else {
          const record = await sr.entities.Location.create({
            ...payload,
            code: code || `LOC-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
          });
          byCode.set(String(record.code).toLowerCase(), record);
          byName.set(name.toLowerCase(), record);
          created += 1;
        }
      } catch (error) {
        errors.push({ row: index + 2, message: error?.message || "Could not save the branch" });
      }
    }

    await logAudit(db, {
      orgId: org.id,
      actor: { email: context.user.email, full_name: profile.full_name },
      action: "locations.imported",
      entityType: "Location",
      entityId: org.id,
      details: `${created} created · ${updated} updated · ${data.filename || "upload"}`,
    });

    return { created, updated, skipped: errors.length, errors: errors.slice(0, 6) };
  });

export const importFeedback = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(Payload)
  .handler(async ({ data, context }) => {
    const db = context.getDb();
    const sr = db.asServiceRole;
    const { org, profile, membership } = await requireOrg(db, context.user, MANAGERS);
    const rows = (await readRows(db, data, FEEDBACK_SCHEMA)).map(normalize);
    if (rows.length > MAX_ROWS) {
      throw Object.assign(new Error(`Import at most ${MAX_ROWS} feedback rows at a time.`), { status: 400 });
    }

    const [locationsRaw, departmentsRaw, categoriesRaw] = await Promise.all([
      sr.entities.Location.filter({ organization_id: org.id }, { limit: 500 }),
      sr.entities.Department.filter({ organization_id: org.id }, { limit: 200 }),
      sr.entities.IssueCategory.filter({ organization_id: org.id }, { limit: 300 }),
    ]);
    const locByName = new Map(rowsOf(locationsRaw).map((row) => [String(row.name).toLowerCase(), row]));
    const locByCode = new Map(
      rowsOf(locationsRaw)
        .filter((row) => row.code)
        .map((row) => [String(row.code).toLowerCase(), row])
    );
    const deptByName = new Map(rowsOf(departmentsRaw).map((row) => [String(row.name).toLowerCase(), row]));
    const catByName = new Map(rowsOf(categoriesRaw).map((row) => [String(row.name).toLowerCase(), row]));

    const payloads = [];
    const errors = [];

    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      const body = text(row, "text", "feedback", "feedbacktext", "comment", "comments", "review", "message", "remarks", "description");
      if (body.length < 5) {
        errors.push({ row: index + 2, message: "Feedback text is required (minimum 5 characters)" });
        continue;
      }

      const ratingRaw = number(row, "rating", "stars", "score");
      const rating = ratingRaw !== null && ratingRaw >= 1 && ratingRaw <= 5 ? Math.round(ratingRaw) : 0;

      const categoryName = text(row, "category", "issuecategory", "topic");
      const category = categoryName ? catByName.get(categoryName.toLowerCase()) : null;

      const locationKey = text(row, "location", "branch", "store", "campus", "locationcode", "branchcode", "storecode");
      const location = locationKey
        ? locByName.get(locationKey.toLowerCase()) || locByCode.get(locationKey.toLowerCase())
        : null;
      if (membership.role === "manager" && !canAccessLocation(membership, location?.id)) {
        errors.push({ row: index + 2, message: "Feedback must match one of your assigned locations." });
        continue;
      }

      const departmentName = text(row, "department", "team");
      const department = category?.department_id
        ? { id: category.department_id, name: category.department_name }
        : departmentName
        ? deptByName.get(departmentName.toLowerCase())
        : null;

      const anonymous = flag(row, "anonymous", "isanonymous");

      payloads.push({
        organization_id: org.id,
        reference: makeReference(),
        location_id: location?.id || "",
        department_id: department?.id || "",
        category: category?.name || categoryName,
        rating,
        text: body.slice(0, 4000),
        source: text(row, "source", "channel") || "CSV Import",
        language: text(row, "language", "lang") || "English",
        is_anonymous: anonymous,
        submitter_name: anonymous ? "" : text(row, "name", "customer", "submittername", "student"),
        submitter_email: anonymous ? "" : text(row, "email", "customeremail", "submitteremail"),
        submitter_phone: anonymous ? "" : text(row, "phone", "mobile", "contact"),
        attachments: [],
        status: "pending",
        visibility: category?.sensitive ? "restricted" : "standard",
        submitted_at: dateOf(text(row, "submittedat", "date", "createdat", "timestamp", "feedbackdate")),
        created_by_name: anonymous ? "Anonymous" : profile.full_name,
      });
    }

    if (payloads.length) {
      await sr.entities.Feedback.bulkCreate(payloads);
      await logAudit(db, {
        orgId: org.id,
        actor: { email: context.user.email, full_name: profile.full_name },
        action: "feedback.imported",
        entityType: "Feedback",
        entityId: org.id,
        details: `${payloads.length} records · ${data.filename || "upload"}`,
      });
    }

    return { created: payloads.length, skipped: errors.length, errors: errors.slice(0, 6) };
  });