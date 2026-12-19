export const ANALYSIS_BATCH_SIZE = 5;

const delay = (duration) => new Promise((resolve) => setTimeout(resolve, duration));

export async function runAnalysisQueue(runBatch, onProgress = () => {}) {
  const completedIds = new Set();
  const summary = { processed: 0, succeeded: 0, failed: 0 };

  while (true) {
    const batch = await runBatch(ANALYSIS_BATCH_SIZE);
    if (!batch?.processed) break;
    if (!Array.isArray(batch.results) || batch.results.length !== batch.processed) {
      throw new Error("Analysis returned an incomplete batch result.");
    }

    let retryAfterMs = batch.retryAfterMs || 0;
    for (const result of batch.results) {
      if (result.retryable) {
        retryAfterMs = Math.max(retryAfterMs, result.retryAfterMs || 0);
        continue;
      }
      if (completedIds.has(result.id)) {
        throw new Error("Analysis stopped because feedback is still pending after a batch.");
      }
      completedIds.add(result.id);
      if (result.ok) summary.succeeded += 1;
      else summary.failed += 1;
      summary.processed += 1;
    }

    onProgress(summary.processed);

    if (retryAfterMs) {
      await delay(retryAfterMs);
      continue;
    }

    if (batch.processed < ANALYSIS_BATCH_SIZE) break;
  }

  return summary;
}
