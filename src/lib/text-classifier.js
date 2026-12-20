// Multilingual text classifier: character n-gram + word features with Multinomial Naive Bayes.
// Works for English, Telugu/Hindi script and Latin-script code-mix (Tenglish/Hinglish) with no external service.

export function tokenize(text) {
  const normalized = String(text ?? "").toLowerCase().normalize("NFC");
  const words = normalized.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const features = [];
  for (const word of words) {
    features.push(`w:${word}`);
    const padded = `^${word}$`;
    for (let n = 2; n <= 4; n += 1) {
      for (let i = 0; i + n <= padded.length; i += 1) features.push(`c${n}:${padded.slice(i, i + n)}`);
    }
  }
  return features;
}

export function trainNaiveBayes(rows, alpha = 0.3) {
  const labels = [...new Set(rows.map((row) => row.label))].sort();
  const counts = Object.fromEntries(labels.map((label) => [label, new Map()]));
  const totals = Object.fromEntries(labels.map((label) => [label, 0]));
  const docs = Object.fromEntries(labels.map((label) => [label, 0]));
  const vocabulary = new Set();
  for (const row of rows) {
    docs[row.label] += 1;
    for (const feature of tokenize(row.text)) {
      counts[row.label].set(feature, (counts[row.label].get(feature) ?? 0) + 1);
      totals[row.label] += 1;
      vocabulary.add(feature);
    }
  }
  return { labels, counts, totals, docs, vocabularySize: vocabulary.size, alpha, size: rows.length };
}

export function predict(model, text) {
  const features = tokenize(text);
  let best = null;
  let bestScore = -Infinity;
  for (const label of model.labels) {
    let score = Math.log(model.docs[label] / model.size);
    const denominator = model.totals[label] + model.alpha * model.vocabularySize;
    for (const feature of features) {
      score += Math.log(((model.counts[label].get(feature) ?? 0) + model.alpha) / denominator);
    }
    if (score > bestScore) {
      bestScore = score;
      best = label;
    }
  }
  return best;
}

export function confusionMatrix(truth, predicted, labels) {
  const index = new Map(labels.map((label, i) => [label, i]));
  const matrix = labels.map(() => labels.map(() => 0));
  truth.forEach((actual, i) => {
    matrix[index.get(actual)][index.get(predicted[i])] += 1;
  });
  return matrix;
}

export function macroF1(truth, predicted, labels) {
  const perClass = labels.map((label) => {
    let tp = 0, fp = 0, fn = 0;
    truth.forEach((actual, i) => {
      if (actual === label && predicted[i] === label) tp += 1;
      else if (actual !== label && predicted[i] === label) fp += 1;
      else if (actual === label && predicted[i] !== label) fn += 1;
    });
    const precision = tp + fp ? tp / (tp + fp) : 0;
    const recall = tp + fn ? tp / (tp + fn) : 0;
    const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
    return { label, precision, recall, f1, support: tp + fn };
  });
  return { macroF1: perClass.reduce((sum, c) => sum + c.f1, 0) / perClass.length, perClass };
}

export function accuracy(truth, predicted) {
  if (!truth.length) return 0;
  return truth.filter((actual, i) => actual === predicted[i]).length / truth.length;
}
