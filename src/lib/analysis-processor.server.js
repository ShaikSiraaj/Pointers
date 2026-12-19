import { analyzeFeedbackRecord } from "@/lib/analysis.server";

const MAX_ANALYSES_PER_RUN = 15;
const WORKER_COUNT = 3;
const STALE_PROCESSING_MS = 10 * 60 * 1000;

async function markFailed(sr, feedback, error) {
  try {
    await sr.entities.Feedback.update(feedback.id, {
      status: "failed",
      analysis_error: error?.message || "AI analysis failed",
    });
  } catch (statusError) {
    console.error(`Could not mark feedback ${feedback.id} as failed after automatic analysis.`, statusError);
  }
}

export async function processPendingFeedback(db) {
  const sr = db.asServiceRole;
  const cutoff = new Date(Date.now() - STALE_PROCESSING_MS).toISOString();
  await sr.entities.Feedback.updateMany(
    { status: "processing", updated_date: { $lt: cutoff } },
    { status: "pending", analysis_error: "Previous analysis did not finish; automatically retrying." }
  );

  const pending = await sr.entities.Feedback.filter(
    { status: "pending" },
    { sort: "created_date", limit: MAX_ANALYSES_PER_RUN }
  );
  const organizations = new Map();
  const results = [];
  let cursor = 0;
  let retryAfterMs = 0;

  await Promise.all(Array.from({ length: Math.min(WORKER_COUNT, pending.length) }, async () => {
    while (cursor < pending.length) {
      if (retryAfterMs) break;
      const feedback = pending[cursor];
      cursor += 1;
      try {
        let organizationPromise = organizations.get(feedback.organization_id);
        if (!organizationPromise) {
          organizationPromise = sr.entities.Organization.get(feedback.organization_id);
          organizations.set(feedback.organization_id, organizationPromise);
        }
        const org = await organizationPromise;
        if (org.status !== "active") {
          await markFailed(sr, feedback, new Error("Organization is not active; feedback was not analysed."));
          results.push({ id: feedback.id, ok: false, skipped: true, reason: "Organization is not active." });
          continue;
        }
        if (org.ai_provider === "external" && !org.external_api_url) {
          throw new Error("The external ML endpoint is not configured.");
        }
        await analyzeFeedbackRecord(db, {
          feedback,
          org,
          actor: { email: "analysis-cron", full_name: "Automatic analysis" },
          automatic: true,
        });
        results.push({ id: feedback.id, ok: true });
      } catch (error) {
        if (error?.status === 429) {
          retryAfterMs = Math.max(retryAfterMs, error.retryAfterMs || 60000);
          results.push({
            id: feedback.id,
            ok: false,
            skipped: true,
            retryable: true,
            retryAfterMs: error.retryAfterMs || 60000,
            message: error.message,
          });
          continue;
        }
        if (error?.status === 409) {
          results.push({ id: feedback.id, ok: false, skipped: true, reason: error.message });
          continue;
        }
        await markFailed(sr, feedback, error);
        console.error(`Automatic feedback analysis failed for ${feedback.id}.`, error);
        results.push({ id: feedback.id, ok: false, message: error?.message || "AI analysis failed" });
      }
    }
  }));

  return {
    examined: pending.length,
    processed: results.filter((result) => !result.skipped).length,
    succeeded: results.filter((result) => result.ok).length,
    failed: results.filter((result) => !result.ok && !result.skipped).length,
    skipped: results.filter((result) => result.skipped).length,
    retryAfterMs,
    results,
  };
}
