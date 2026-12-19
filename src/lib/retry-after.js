const MAX_RETRY_DELAY_MS = 24 * 60 * 60 * 1000;

export function getRetryDelayMs(value, now = Date.now()) {
  if (!value) return 60000;
  const seconds = Number(value);
  const delay = Number.isFinite(seconds)
    ? seconds * 1000
    : Date.parse(value) - now;
  if (!Number.isFinite(delay)) return 60000;
  return Math.min(MAX_RETRY_DELAY_MS, Math.max(1000, delay));
}
