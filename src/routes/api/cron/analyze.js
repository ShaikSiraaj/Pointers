import { createFileRoute } from "@tanstack/react-router";
import { getServerDb } from "@/lib/db.server";
import { processPendingFeedback } from "@/lib/analysis-processor.server";

function authorized(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return request.headers.get("authorization") === `Bearer ${secret}` ||
    request.headers.get("x-cron-secret") === secret;
}

async function handle(request) {
  if (!authorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await processPendingFeedback(getServerDb());
    return Response.json({ ok: result.failed === 0, ...result });
  } catch (error) {
    console.error("Automatic feedback analysis cron failed.", error);
    return Response.json(
      { ok: false, error: error?.message || "Automatic feedback analysis failed." },
      { status: 500 }
    );
  }
}

export const Route = createFileRoute("/api/cron/analyze")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request),
      POST: ({ request }) => handle(request),
    },
  },
});
