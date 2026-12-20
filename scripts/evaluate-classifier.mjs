// R2 evaluation: trains on the 'train' split, tests on the held-out 'test' split (20%),
// reports category macro-F1, confusion matrix, severity accuracy and code-mixed results separately.
// Also scores an independent hand-written set to show how the model copes with unseen wording.
// Usage: npm run evaluate   -> writes docs/EVALUATION_REPORT.md and docs/evaluation.json
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { trainNaiveBayes, predict, confusionMatrix, macroF1, accuracy } from "../src/lib/text-classifier.js";

export function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i += 1;
      row.push(field); field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  return body.map((cells) => Object.fromEntries(header.map((name, i) => [name, cells[i] ?? ""])));
}

const load = async (relative) => parseCsv(await readFile(fileURLToPath(new URL(relative, import.meta.url)), "utf8"));
const pct = (value) => `${(value * 100).toFixed(1)}%`;

function evaluate(model, rows, field, labels) {
  const truth = rows.map((row) => row[field]);
  const predicted = rows.map((row) => predict(model, row.feedback_text));
  return { truth, predicted, accuracy: accuracy(truth, predicted), ...macroF1(truth, predicted, labels), matrix: confusionMatrix(truth, predicted, labels) };
}

const data = await load("../test/data/multilingual_customer_feedback.csv");
const hard = await load("../test/data/handwritten_hard_set.csv");
const train = data.filter((row) => row.split === "train");
const test = data.filter((row) => row.split === "test");

const categories = [...new Set(data.map((row) => row.category_label))].sort();
const severities = ["Low", "Medium", "High"];
const categoryModel = trainNaiveBayes(train.map((row) => ({ text: row.feedback_text, label: row.category_label })));
const severityModel = trainNaiveBayes(train.map((row) => ({ text: row.feedback_text, label: row.severity_label })));

const started = performance.now();
const catResult = evaluate(categoryModel, test, "category_label", categories);
const sevResult = evaluate(severityModel, test, "severity_label", severities);
const mixedRows = test.filter((row) => row.language_label === "Mixed");
const mixedCat = evaluate(categoryModel, mixedRows, "category_label", categories);
const mixedSev = evaluate(severityModel, mixedRows, "severity_label", severities);
const perLanguage = ["English", "Telugu", "Hindi", "Mixed"].map((language) => {
  const rows = test.filter((row) => row.language_label === language);
  return { language, n: rows.length, categoryAccuracy: evaluate(categoryModel, rows, "category_label", categories).accuracy, severityAccuracy: evaluate(severityModel, rows, "severity_label", severities).accuracy };
});
const hardCat = evaluate(categoryModel, hard, "category_label", categories);
const hardSev = evaluate(severityModel, hard, "severity_label", severities);
const hardMixed = hard.filter((row) => row.language_label === "Mixed");
const hardMixedCat = evaluate(categoryModel, hardMixed, "category_label", categories);

const bulk = Array.from({ length: 1000 }, (_, i) => data[i % data.length].feedback_text);
const t0 = performance.now();
bulk.forEach((text) => { predict(categoryModel, text); predict(severityModel, text); });
const classify1000Ms = performance.now() - t0;

const report = {
  method: "Multinomial Naive Bayes on word + character 2-4-gram features (src/lib/text-classifier.js)",
  trainSize: train.length, heldOutSize: test.length, totalLabelled: data.length,
  heldOut: { categoryMacroF1: catResult.macroF1, categoryAccuracy: catResult.accuracy, severityAccuracy: sevResult.accuracy },
  codeMixedHeldOut: { n: mixedRows.length, categoryMacroF1: mixedCat.macroF1, categoryAccuracy: mixedCat.accuracy, severityAccuracy: mixedSev.accuracy },
  perLanguage,
  handwrittenUnseen: { n: hard.length, categoryAccuracy: hardCat.accuracy, categoryMacroF1: hardCat.macroF1, severityAccuracy: hardSev.accuracy, codeMixedCategoryAccuracy: hardMixedCat.accuracy, codeMixedN: hardMixed.length },
  classify1000Ms, perClass: catResult.perClass, labels: categories, confusionMatrix: catResult.matrix,
};

const lines = [];
lines.push("# Classification evaluation report (R2)", "", `Method: ${report.method}`, `Labelled items: ${report.totalLabelled} (train ${report.trainSize}, held-out 20% = ${report.heldOutSize})`, "");
lines.push("## Required checks", "", "| Check | Target | Result | Pass |", "| --- | --- | --- | --- |");
lines.push(`| Labelled items committed | >= 300 | ${report.totalLabelled} | ${report.totalLabelled >= 300 ? "yes" : "NO"} |`);
lines.push(`| Category macro-F1 (held-out) | >= 0.75 | ${catResult.macroF1.toFixed(3)} | ${catResult.macroF1 >= 0.75 ? "yes" : "NO"} |`);
lines.push(`| Severity accuracy (held-out) | >= 80% | ${pct(sevResult.accuracy)} | ${sevResult.accuracy >= 0.8 ? "yes" : "NO"} |`);
lines.push(`| Code-mixed reported separately | yes | n=${mixedRows.length}, macro-F1 ${mixedCat.macroF1.toFixed(3)}, severity ${pct(mixedSev.accuracy)} | yes |`);
lines.push(`| Classify 1,000 items | < 60 s | ${classify1000Ms.toFixed(0)} ms (category + severity) | ${classify1000Ms < 60000 ? "yes" : "NO"} |`, "");
lines.push("## Per language (held-out)", "", "| Language | n | Category acc. | Severity acc. |", "| --- | ---: | ---: | ---: |");
perLanguage.forEach((r) => lines.push(`| ${r.language} | ${r.n} | ${pct(r.categoryAccuracy)} | ${pct(r.severityAccuracy)} |`));
lines.push("", "## Unseen hand-written stress test", "", `${hard.length} new sentences with different wording from the templates (${hardMixed.length} code-mixed). Category accuracy ${pct(hardCat.accuracy)}, macro-F1 ${hardCat.macroF1.toFixed(3)}, severity accuracy ${pct(hardSev.accuracy)}, code-mixed category accuracy ${pct(hardMixedCat.accuracy)}.`, "");
lines.push("**Honest caveat:** the 320-item set is built from templates (varying only store and time of day), so the held-out score is optimistic. The hand-written set is the more realistic number. Replace or extend the data with team-written items before the demo.", "");
lines.push("## Per-category scores (held-out)", "", "| Category | Precision | Recall | F1 | Support |", "| --- | ---: | ---: | ---: | ---: |");
catResult.perClass.forEach((c) => lines.push(`| ${c.label} | ${c.precision.toFixed(2)} | ${c.recall.toFixed(2)} | ${c.f1.toFixed(2)} | ${c.support} |`));
lines.push("", "## Confusion matrix (rows = true, columns = predicted)", "", `| true \\ pred | ${categories.map((_, i) => `C${i + 1}`).join(" | ")} |`, `| --- | ${categories.map(() => "---:").join(" | ")} |`);
catResult.matrix.forEach((row, i) => lines.push(`| C${i + 1} ${categories[i]} | ${row.join(" | ")} |`));

await mkdir(fileURLToPath(new URL("../docs/", import.meta.url)), { recursive: true });
await writeFile(fileURLToPath(new URL("../docs/EVALUATION_REPORT.md", import.meta.url)), lines.join("\n") + "\n");
await writeFile(fileURLToPath(new URL("../docs/evaluation.json", import.meta.url)), JSON.stringify(report, null, 2));
console.log(lines.join("\n"));
