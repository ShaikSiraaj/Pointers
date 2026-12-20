export const IMPORT_BATCH_SIZE = 500;

export function chunkRows(rows, size = IMPORT_BATCH_SIZE) {
  if (!Number.isInteger(size) || size < 1) throw new RangeError("Batch size must be a positive integer.");
  const batches = [];
  for (let index = 0; index < rows.length; index += size) {
    batches.push(rows.slice(index, index + size));
  }
  return batches;
}

export function mergeImportSummary(target, batch, rowOffset = 0) {
  for (const key of ["created", "updated", "skipped", "departments", "linked", "assignments"]) {
    if (Number.isFinite(batch?.[key])) target[key] = (target[key] || 0) + batch[key];
  }
  if (Array.isArray(batch?.errors)) {
    target.errors.push(...batch.errors.map((error) => ({
      ...error,
      row: Number.isFinite(error.row) ? error.row + rowOffset : error.row,
    })));
    if (target.errors.length > 50) target.errors.length = 50;
  }
  if (Array.isArray(batch?.credentials)) target.credentials.push(...batch.credentials);
  return target;
}
