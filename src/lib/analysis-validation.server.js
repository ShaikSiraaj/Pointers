import { createHash } from "node:crypto";

const SAFE_ACTION_WORDS = /\b(review|investigate|check|confirm|inspect|contact|repair|update|clean|replace|escalate|assign|train|monitor|follow[- ]up|verify|assess|route)\b/i;
const UNSUPPORTED_PROMISES = /\b(guarantee|will refund|refund you|compensate|free of charge|we admit|we promise)\b/i;

export function normalizedText(value) {
  return String(value || "").replace(/\s+/g, " ").trim().toLocaleLowerCase();
}

export function isEvidenceInFeedback(evidence, feedbackText) {
  const quote = normalizedText(evidence);
  return quote.length >= 5 && normalizedText(feedbackText).includes(quote);
}

export function safeRecommendation(value, feedbackText, fallback) {
  const action = String(value || "").trim();
  const text = normalizedText(feedbackText);
  const hasUnsupportedNumber = (action.match(/\b\d+(?:[.,]\d+)?%?\b/g) || []).some(
    (number) => !text.includes(number.toLocaleLowerCase())
  );
  if (
    action.length < 8 ||
    action.length > 500 ||
    !SAFE_ACTION_WORDS.test(action) ||
    UNSUPPORTED_PROMISES.test(action) ||
    hasUnsupportedNumber
  ) {
    return { value: fallback, accepted: false };
  }
  return { value: action, accepted: true };
}

export function issueAnalysisIdentity(feedbackId, issue) {
  const identity = [
    feedbackId,
    normalizedText(issue.category),
    normalizedText(issue.subcategory),
    normalizedText(issue.evidence),
  ].join("\n");
  return createHash("sha256").update(identity).digest("hex");
}
