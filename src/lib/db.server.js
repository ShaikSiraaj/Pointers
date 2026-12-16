import { createClient } from "@supabase/supabase-js";
import { COLUMNS, TABLES } from "@/lib/db-schema";
import { extractRows } from "@/lib/extract.server";
import { invokeLLM } from "@/lib/llm.server";

// Server-only data layer. Exposes the same small API the rest of the server code uses
// (db.asServiceRole.entities.X.filter/get/create/update/...), implemented on Supabase Postgres.

let admin;
export function getAdmin() {
  if (admin) return admin;
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your .env file.");
  admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return admin;
}

const fail = (error, status) => Object.assign(new Error(error.message || String(error)), { status: status || 500, code: error.code });
const OPS = { $gte: "gte", $gt: "gt", $lte: "lte", $lt: "lt", $ne: "neq", $in: "in" };

function applyFilters(q, query = {}) {
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined) continue;
    if (value === null) q = q.is(key, null);
    else if (typeof value === "object" && !Array.isArray(value)) {
      for (const [op, v] of Object.entries(value)) {
        if (!OPS[op]) throw new Error(`Unsupported filter operator ${op}`);
        q = q[OPS[op]](key, v);
      }
    } else q = q.eq(key, value);
  }
  return q;
}

function clean(table, payload) {
  const allowed = new Set(COLUMNS[table]);
  const out = {};
  for (const [k, v] of Object.entries(payload || {})) if (allowed.has(k) && v !== undefined) out[k] = v;
  return out;
}

function entity(name) {
  const table = TABLES[name];
  const from = () => getAdmin().from(table);
  const unwrap = ({ data, error }) => {
    if (error) throw fail(error);
    return data;
  };
  return {
    async count(query = {}) {
      let q = applyFilters(from().select("*", { count: "exact", head: true }), query);
      const { count, error } = await q;
      if (error) throw fail(error);
      return count || 0;
    },
    async filter(query = {}, options = {}) {
      const { sort, limit = 1000, skip = 0 } = options || {};
      let q = applyFilters(from().select("*"), query);
      if (sort) q = q.order(sort.replace(/^-/, ""), { ascending: !sort.startsWith("-") });
      return unwrap(await q.range(skip, skip + limit - 1));
    },
    async list(sort, limit = 1000) {
      return this.filter({}, { sort, limit });
    },
    async get(id) {
      const { data, error } = await from().select("*").eq("id", id).maybeSingle();
      if (error) throw fail(error);
      if (!data) throw fail({ message: `${name} not found` }, 404);
      return data;
    },
    async create(payload) {
      return unwrap(await from().insert(clean(table, payload)).select().single());
    },
    async bulkCreate(rows) {
      const out = [];
      for (let i = 0; i < rows.length; i += 500) {
        out.push(...unwrap(await from().insert(rows.slice(i, i + 500).map((r) => clean(table, r))).select()));
      }
      return out;
    },
    async update(id, patch) {
      const timestampColumn = COLUMNS[table].includes("updated_at") ? "updated_at" : "updated_date";
      const body = clean(table, { ...patch, [timestampColumn]: new Date().toISOString() });
      delete body.id;
      return unwrap(await from().update(body).eq("id", id).select().single());
    },
    async updateMany(query, update) {
      const patch = update?.$set ?? update;
      const timestampColumn = COLUMNS[table].includes("updated_at") ? "updated_at" : "updated_date";
      return unwrap(await applyFilters(
        from().update(clean(table, { ...patch, [timestampColumn]: new Date().toISOString() })),
        query
      ).select("id"));
    },
    async delete(id) {
      unwrap(await from().delete().eq("id", id));
      return { success: true };
    },
    async deleteMany(query = {}) {
      unwrap(await applyFilters(from().delete(), Object.keys(query).length ? query : { id: { $ne: "" } }));
      return { success: true };
    },
  };
}

const entities = new Proxy({}, { get: (_, name) => (TABLES[name] ? entity(name) : undefined) });

const integrations = {
  Core: {
    InvokeLLM: (args) => invokeLLM(args),
    async ExtractDataFromUploadedFile({ file_url }) {
      try {
        const { data, error } = await getAdmin().storage.from("uploads").download(file_url);
        if (error) throw error;
        const rows = await extractRows(Buffer.from(await data.arrayBuffer()), file_url);
        return { status: "success", output: { rows } };
      } catch (err) {
        return { status: "error", details: err.message };
      }
    },
  },
};

// Same shape the app code expects: db.asServiceRole.entities / .integrations
const db = { asServiceRole: { entities, integrations } };
export const getServerDb = () => db;

// Verifies a "Bearer <supabase access token>" header and returns the signed-in user with their profile.
export async function authenticate(request) {
  const header = request?.headers?.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return null;
  const { data, error } = await getAdmin().auth.getUser(token);
  if (error || !data?.user) return null;
  const u = data.user;
  const { data: profile } = await getAdmin().from("profiles").select("*").eq("id", u.id).maybeSingle();
  return {
    ...(profile || {}),
    id: u.id,
    email: u.email,
    full_name: profile?.full_name || u.user_metadata?.full_name || u.email?.split("@")[0],
    role: profile?.role || "user",
  };
}
