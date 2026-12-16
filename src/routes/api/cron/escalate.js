import { getAdmin, getServerDb } from "@/lib/db.server";
import { runEscalationSweep } from "@/lib/escalation.server";
import { detectEmergingForOrg } from "@/lib/analysis.server";
import { createFileRoute } from "@tanstack/react-router";
import { randomUUID } from "node:crypto";

const activeSweeps = new Set();

function authorized(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") || "";
  return header === `Bearer ${secret}` ||
    request.headers.get("x-cron-secret") === secret;
}

async function handle(request) {
  if (!authorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getServerDb();
  const sr = db.asServiceRole;
  const limit = 100;
  let skip = 0;
  let organizations = 0;
  let processed = 0;
  let warnings = 0;
  let escalatedL2 = 0;
  let escalatedL3 = 0;
  let emergingAlerts = 0;
  const failures = [];

  while (true) {
    const batch = await sr.entities.Organization.filter(
      { status: "active" },
      { limit, skip, sort: "created_date" }
    );
    if (!batch.length) break;
    for (const org of batch) {
      organizations += 1;
      if (activeSweeps.has(org.id)) {
        failures.push({ organizationId: org.id, error: "Sweep already active" });
        continue;
      }
      const lockToken = randomUUID();
      const { data: locked, error: lockError } = await getAdmin().rpc("claim_escalation_sweep", {
        p_organization_id: org.id,
        p_lock_token: lockToken,
        p_lease_seconds: 900,
      });
      if (lockError) throw lockError;
      if (!locked) {
        failures.push({ organizationId: org.id, error: "Sweep is active on another worker" });
        continue;
      }
      activeSweeps.add(org.id);
      try {
        const result = await runEscalationSweep(db, {
          org,
          now: new Date(),
          limit: 300,
          triggeredBy: "cron",
        });
        processed += result.processed;
        warnings += result.warnings;
        escalatedL2 += result.l2;
        escalatedL3 += result.l3;
        const alerts = await detectEmergingForOrg(db, {
          org,
          actor: { email: "cron", full_name: "Scheduled job" },
        });
        emergingAlerts += alerts.length;
      } catch (error) {
        failures.push({
          organizationId: org.id,
          error: error?.message || "Sweep failed",
        });
      } finally {
        activeSweeps.delete(org.id);
        const { error: releaseError } = await getAdmin().rpc("release_escalation_sweep", {
          p_organization_id: org.id,
          p_lock_token: lockToken,
        });
        if (releaseError) {
          failures.push({
            organizationId: org.id,
            error: `Could not release sweep lock: ${releaseError.message}`,
          });
        }
      }
    }
    if (batch.length < limit) break;
    skip += limit;
  }

  return Response.json({
    ok: failures.length === 0,
    organizations,
    processed,
    warnings,
    escalatedL2,
    escalatedL3,
    emergingAlerts,
    failures,
  });
}

export const Route = createFileRoute("/api/cron/escalate")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request),
      POST: ({ request }) => handle(request),
    },
  },
});
