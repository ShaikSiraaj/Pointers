import { performance } from "node:perf_hooks";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const datasetPath = fileURLToPath(new URL("../test/data/multilingual_customer_feedback.csv", import.meta.url));
const csv = await readFile(datasetPath, "utf8");
const lines = csv.trim().split(/\r?\n/);
const header = lines.shift().split(",");
const textIndex = header.indexOf("feedback_text");
const categoryIndex = header.indexOf("category_label");
const records = lines.map((line) => {
  const columns = line.match(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)?.map((field) => {
    let value = field.startsWith(",") ? field.slice(1) : field;
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1).replaceAll('""', '"');
    return value;
  });
  return { text: columns?.[textIndex] || "", category: columns?.[categoryIndex] || "" };
});

const categoryTerms = {
  "Billing and Payment": ["billing", "payment", "pay", "queue", "bill"],
  "Product Availability": ["stock", "available", "shelf"],
  "Product Quality": ["spoiled", "smell", "quality", "expired"],
  "Pricing Issues": ["price", "charged", "checkout", "charges"],
  "Staff Behaviour": ["staff", "rude", "help"],
  "Store Cleanliness": ["dirty", "clean", "washroom"],
  "Delivery Issues": ["delivery", "late", "damaged", "package"],
  "Digital Application Issues": ["app", "crash", "application"],
  "Return and Refund": ["refund", "return", "account"],
  "Positive Feedback": ["helpful", "good", "everything"],
};

function classify(text) {
  const normalized = text.toLowerCase();
  let best = "Unclassified";
  let bestHits = 0;
  for (const [category, terms] of Object.entries(categoryTerms)) {
    const hits = terms.reduce((count, term) => count + (normalized.includes(term) ? 1 : 0), 0);
    if (hits > bestHits) {
      best = category;
      bestHits = hits;
    }
  }
  return best;
}

const workload = Array.from({ length: 1000 }, (_, index) => records[index % records.length].text);
const started = performance.now();
const predictions = workload.map(classify);
const elapsedMs = performance.now() - started;

console.log(`Classified ${predictions.length} items in ${elapsedMs.toFixed(2)} ms`);
console.log(`Throughput: ${(predictions.length / (elapsedMs / 1000)).toFixed(0)} items/second`);
if (elapsedMs >= 60_000) {
  console.error("Benchmark failed: 1000 items exceeded 60 seconds.");
  process.exitCode = 1;
}
