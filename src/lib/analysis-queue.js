export const ANALYSIS_BATCH_SIZE = 5;

export async function runAnalysisQueue(runBatch, onProgress = () => {}) {
  const completedIds = new Set();
  const summary = { processed: 0, succeeded: 0, failed: 0 };

  while (true) {
    const batch = await runBatch(ANALYSIS_BATCH_SIZE);
    if (!batch?.processed) break;
    if (!Array.isArray(batch.results) || batch.results.length !== batch.processed) {
      throw new Error("Analysis returned an incomplete batch result.");
    }

    for (const result of batch.results) {
      if (completedIds.has(result.id)) {
        throw new Error("Analysis stopped because feedback is still pending after a batch.");
      }
      completedIds.add(result.id);
      if (result.ok) summary.succeeded += 1;
      else summary.failed += 1;
    }

    summary.processed += batch.processed;
    onProgress(summary.processed);

    if (batch.processed < ANALYSIS_BATCH_SIZE) break;
  }

  return summary;
}
