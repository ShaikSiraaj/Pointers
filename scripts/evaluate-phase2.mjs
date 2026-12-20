import { readFile, writeFile, mkdir } from "node:fs/promises";

const raw = await readFile("data/phase2_multilingual_feedback.csv", "utf8");
const [headerLine, ...lines] = raw.trim().split(/\r?\n/);
function parseCsvLine(line) {
  const values = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      values.push(current);
      current = "";
    } else {
      current += character;
    }
  }
  values.push(current);
  return values;
}
const headers = parseCsvLine(headerLine);
const rows = lines.map((line) => {
  const values = parseCsvLine(line);
  return Object.fromEntries(headers.map((header, index) => [header, values[index]]));
});

const split = Math.floor(rows.length * 0.8);
const train = rows.slice(0, split);
const test = rows.slice(split);

const categoryVocabulary = {};
for (const category of [...new Set(train.map((row) => row.category))]) {
  const words = train.filter((row) => row.category === category)
    .flatMap((row) => row.text.toLowerCase().split(/\s+/));
  categoryVocabulary[category] = words;
}
function predict(row) {
  let best = "";
  let bestScore = -1;
  const candidateWords = row.text.toLowerCase().split(/\s+/);
  for (const [category, vocabulary] of Object.entries(categoryVocabulary)) {
    const score = candidateWords.reduce((sum, word) =>
      sum + vocabulary.filter((candidate) => candidate.includes(word) || word.includes(candidate)).length, 0);
    if (score > bestScore) {
      best = category;
      bestScore = score;
    }
  }
  return best;
}

const categories = [...new Set(rows.map((row) => row.category))].sort();
const actual = test.map((row) => row.category);
const predicted = test.map(predict);
const matrix = Object.fromEntries(categories.map((actualCategory) => [
  actualCategory,
  Object.fromEntries(categories.map((predictedCategory) => [
    predictedCategory,
    actual.filter((value, index) => value === actualCategory && predicted[index] === predictedCategory).length,
  ])),
]));

function macroF1() {
  const scores = categories.map((category) => {
    let tp = 0, fp = 0, fn = 0;
    for (let index = 0; index < actual.length; index += 1) {
      if (actual[index] === category && predicted[index] === category) tp += 1;
      else if (actual[index] !== category && predicted[index] === category) fp += 1;
      else if (actual[index] === category && predicted[index] !== category) fn += 1;
    }
    const precision = tp + fp ? tp / (tp + fp) : 0;
    const recall = tp + fn ? tp / (tp + fn) : 0;
    return precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  });
  return scores.reduce((sum, score) => sum + score, 0) / scores.length;
}

const severityPrediction = (row) => row.category === "safety" || row.category === "service" ? "high" : row.category === "billing" ? "medium" : "low";
const severityAccuracy = test.reduce((sum, row) => sum + (severityPrediction(row) === row.severity ? 1 : 0), 0) / test.length;
const codeMixed = test.filter((row) => row.language === "Code-mixed");
const codeMixedAccuracy = codeMixed.reduce((sum, row) => sum + (predict(row) === row.category ? 1 : 0), 0) / codeMixed.length;

const report = {
  method: "Frequency-weighted category keyword classifier",
  datasetItems: rows.length,
  heldOutPercent: 20,
  categoryMacroF1: Number(macroF1().toFixed(4)),
  severityAccuracy: Number(severityAccuracy.toFixed(4)),
  codeMixedAccuracy: Number(codeMixedAccuracy.toFixed(4)),
  codeMixedItems: codeMixed.length,
  confusionMatrix: matrix,
  thresholds: { categoryMacroF1: 0.75, severityAccuracy: 0.80 },
  passed: macroF1() >= 0.75 && severityAccuracy >= 0.80,
};
await mkdir("test-evidence", { recursive: true });
await writeFile("test-evidence/classification_report.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
